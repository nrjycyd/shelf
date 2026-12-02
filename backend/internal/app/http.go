package app

import (
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"golang.org/x/crypto/bcrypt"
	"io"
	"log/slog"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

type Server struct {
	Store      *Store
	Config     Config
	Limiter    limiter
	DummyHash  string
	IconClient *http.Client
}

func NewServer(s *Store, c Config) *Server {
	h, e := bcrypt.GenerateFromPassword([]byte(randomToken(24)), 12)
	if e != nil {
		panic(e)
	}
	return &Server{Store: s, Config: c, DummyHash: string(h)}
}
func respond(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if e := json.NewEncoder(w).Encode(v); e != nil {
		slog.Error("write response", "error", e)
	}
}
func (a *Server) fail(w http.ResponseWriter, e error) {
	var p *Problem
	if errors.As(e, &p) {
		respond(w, p.Status, map[string]string{"message": p.Message, "field": p.Field})
		return
	}
	slog.Error("request failed", "error", e)
	respond(w, 500, map[string]string{"message": "服务暂时无法完成操作，请稍后重试"})
}
func decode(w http.ResponseWriter, r *http.Request, v any) error {
	media, _, e := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if e != nil || media != "application/json" {
		return &Problem{415, "请求必须使用 JSON 格式", ""}
	}
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	d := json.NewDecoder(r.Body)
	d.DisallowUnknownFields()
	if e = d.Decode(v); e != nil {
		return bad("请求内容无效或过大", "")
	}
	if e = d.Decode(new(any)); e != io.EOF {
		return bad("请求只能包含一个 JSON 对象", "")
	}
	return nil
}
func (a *Server) protected(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		who, e := a.identity(r)
		if e != nil {
			a.fail(w, &Problem{401, "请先登录管理后台", ""})
			return
		}
		if r.Method != "GET" && r.Method != "HEAD" {
			token := r.Header.Get("X-CSRF-Token")
			if subtle.ConstantTimeCompare([]byte(token), []byte(who.CSRF)) != 1 {
				a.fail(w, &Problem{403, "登录校验已失效，请刷新页面重试", ""})
				return
			}
		}
		next(w, r)
	}
}
func (a *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/v1/icons/{id}", a.serveIcon)
	mux.HandleFunc("POST /api/v1/admin/icons", a.protected(a.uploadIcon))
	mux.HandleFunc("POST /api/v1/admin/icons/fetch", a.protected(a.fetchIconFromURL))
	mux.HandleFunc("GET /api/healthz", func(w http.ResponseWriter, r *http.Request) {
		if e := a.Store.DB.PingContext(r.Context()); e != nil {
			respond(w, 503, map[string]string{"status": "unavailable"})
			return
		}
		respond(w, 200, map[string]string{"status": "ok", "version": Version})
	})
	mux.HandleFunc("GET /api/v1/catalog", func(w http.ResponseWriter, r *http.Request) {
		v, e := a.Store.Catalog(r.Context(), true)
		if e != nil {
			a.fail(w, e)
			return
		}
		respond(w, 200, v)
	})
	mux.HandleFunc("POST /api/v1/auth/login", a.login)
	mux.HandleFunc("GET /api/v1/auth/me", a.protected(func(w http.ResponseWriter, r *http.Request) {
		who, e := a.identity(r)
		if e != nil {
			a.fail(w, e)
			return
		}
		respond(w, 200, who)
	}))
	mux.HandleFunc("POST /api/v1/auth/logout", a.protected(func(w http.ResponseWriter, r *http.Request) {
		c, _ := r.Cookie("shelf_session")
		if _, e := a.Store.DB.ExecContext(r.Context(), "DELETE FROM sessions WHERE token_hash=?", digest(c.Value)); e != nil {
			a.fail(w, e)
			return
		}
		a.cookie(w, "", -1)
		respond(w, 200, map[string]bool{"ok": true})
	}))
	mux.HandleFunc("GET /api/v1/admin/catalog", a.protected(func(w http.ResponseWriter, r *http.Request) {
		v, e := a.Store.Catalog(r.Context(), false)
		if e != nil {
			a.fail(w, e)
			return
		}
		respond(w, 200, v)
	}))
	siteSave := func(create bool) http.HandlerFunc {
		return a.protected(func(w http.ResponseWriter, r *http.Request) {
			var v Site
			if e := decode(w, r, &v); e != nil {
				a.fail(w, e)
				return
			}
			if !create {
				v.ID = r.PathValue("id")
			}
			out, e := a.Store.SaveSite(r.Context(), v, create)
			if e != nil {
				a.fail(w, e)
				return
			}
			respond(w, 200, out)
		})
	}
	mux.HandleFunc("POST /api/v1/admin/sites", siteSave(true))
	mux.HandleFunc("PUT /api/v1/admin/sites/{id}", siteSave(false))
	mux.HandleFunc("POST /api/v1/admin/sites/batch", a.protected(func(w http.ResponseWriter, r *http.Request) {
		var b Batch
		if e := decode(w, r, &b); e != nil {
			a.fail(w, e)
			return
		}
		if e := a.Store.BatchSites(r.Context(), b); e != nil {
			a.fail(w, e)
			return
		}
		respond(w, 200, map[string]bool{"ok": true})
	}))
	mux.HandleFunc("POST /api/v1/admin/sites/import", a.protected(func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			Sites []Site `json:"sites"`
		}
		if e := decode(w, r, &in); e != nil {
			a.fail(w, e)
			return
		}
		if e := a.Store.ImportSites(r.Context(), in.Sites); e != nil {
			a.fail(w, e)
			return
		}
		respond(w, 200, map[string]int{"imported": len(in.Sites)})
	}))
	categorySave := func(create bool) http.HandlerFunc {
		return a.protected(func(w http.ResponseWriter, r *http.Request) {
			var c Category
			if e := decode(w, r, &c); e != nil {
				a.fail(w, e)
				return
			}
			if !create {
				c.ID = r.PathValue("id")
			}
			out, e := a.Store.SaveCategory(r.Context(), c, create)
			if e != nil {
				a.fail(w, e)
				return
			}
			respond(w, 200, out)
		})
	}
	mux.HandleFunc("POST /api/v1/admin/categories", categorySave(true))
	mux.HandleFunc("PUT /api/v1/admin/categories/{id}", categorySave(false))
	mux.HandleFunc("DELETE /api/v1/admin/categories/{id}", a.protected(func(w http.ResponseWriter, r *http.Request) {
		var v struct {
			Version int `json:"version"`
		}
		if e := decode(w, r, &v); e != nil {
			a.fail(w, e)
			return
		}
		if e := a.Store.DeleteCategory(r.Context(), r.PathValue("id"), v.Version); e != nil {
			a.fail(w, e)
			return
		}
		respond(w, 200, map[string]bool{"ok": true})
	}))
	mux.HandleFunc("POST /api/v1/admin/categories/batch", a.protected(func(w http.ResponseWriter, r *http.Request) {
		var b Batch
		if e := decode(w, r, &b); e != nil {
			a.fail(w, e)
			return
		}
		if e := a.Store.BatchCategories(r.Context(), b); e != nil {
			a.fail(w, e)
			return
		}
		respond(w, 200, map[string]bool{"ok": true})
	}))
	mux.HandleFunc("POST /api/v1/admin/categories/reorder", a.protected(func(w http.ResponseWriter, r *http.Request) {
		var b CategoryOrder
		if e := decode(w, r, &b); e != nil {
			a.fail(w, e)
			return
		}
		if e := a.Store.ReorderCategories(r.Context(), b); e != nil {
			a.fail(w, e)
			return
		}
		respond(w, 200, map[string]bool{"ok": true})
	}))
	mux.HandleFunc("PUT /api/v1/admin/settings", a.protected(func(w http.ResponseWriter, r *http.Request) {
		var v Settings
		if e := decode(w, r, &v); e != nil {
			a.fail(w, e)
			return
		}
		if e := a.Store.SaveSettings(r.Context(), v); e != nil {
			a.fail(w, e)
			return
		}
		respond(w, 200, map[string]bool{"ok": true})
	}))
	mux.HandleFunc("PUT /api/v1/admin/plugins", a.protected(func(w http.ResponseWriter, r *http.Request) {
		var p PluginsPayload
		if e := decode(w, r, &p); e != nil {
			a.fail(w, e)
			return
		}
		if e := a.Store.SavePlugins(r.Context(), p); e != nil {
			a.fail(w, e)
			return
		}
		respond(w, 200, map[string]bool{"ok": true})
	}))
	mux.HandleFunc("GET /api/v1/admin/system", a.protected(func(w http.ResponseWriter, r *http.Request) {
		var migration string
		if e := a.Store.DB.QueryRowContext(r.Context(), "SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1").Scan(&migration); e != nil {
			a.fail(w, e)
			return
		}
		dockerVersion, inDocker := ResolveDockerVersion()
		respond(w, 200, map[string]any{
			"version":       Version,
			"dockerVersion": dockerVersion,
			"inDocker":      inDocker,
			"migration":     migration,
			"database":      "SQLite",
			"status":        "运行正常",
		})
	}))
	mux.HandleFunc("POST /api/v1/admin/backup", a.protected(func(w http.ResponseWriter, r *http.Request) {
		dest := filepath.Join(a.Config.DataDir, "backup-"+randomToken(16)+".db")
		defer os.Remove(dest)
		if e := a.Store.Backup(r.Context(), dest); e != nil {
			a.fail(w, e)
			return
		}
		w.Header().Set("Content-Type", "application/vnd.sqlite3")
		w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="shelf-%s.db"`, time.Now().UTC().Format("20060102-150405")))
		http.ServeFile(w, r, dest)
	}))
	mux.HandleFunc("POST /api/v1/admin/restore", a.protected(func(w http.ResponseWriter, r *http.Request) {
		if !a.Limiter.allow(r) {
			w.Header().Set("Retry-After", "900")
			a.fail(w, &Problem{429, "尝试次数过多，请 15 分钟后重试", ""})
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, 64<<20)
		if e := r.ParseMultipartForm(8 << 20); e != nil {
			a.fail(w, bad("请上传有效的数据库备份文件（不超过 64 MB）", "file"))
			return
		}
		defer r.MultipartForm.RemoveAll()

		who, e := a.identity(r)
		if e != nil {
			a.fail(w, &Problem{401, "请先登录管理后台", ""})
			return
		}
		if e := a.verifyAdminPassword(r, who.Username, r.FormValue("password")); e != nil {
			a.fail(w, e)
			return
		}
		file, _, e := r.FormFile("file")
		if e != nil {
			a.fail(w, bad("请选择要恢复的数据库备份文件", "file"))
			return
		}
		defer file.Close()

		header := make([]byte, 16)
		if _, e := io.ReadFull(file, header); e != nil || string(header) != "SQLite format 3\x00" {
			a.fail(w, bad("上传的文件不是有效的 SQLite 数据库备份", "file"))
			return
		}
		tmpPath := filepath.Join(a.Config.DataDir, "restore-"+randomToken(16)+".db")
		defer os.Remove(tmpPath)
		dst, e := os.OpenFile(tmpPath, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if e != nil {
			a.fail(w, e)
			return
		}
		if _, e := dst.Write(header); e != nil {
			dst.Close()
			a.fail(w, e)
			return
		}
		if _, e := io.Copy(dst, file); e != nil {
			dst.Close()
			a.fail(w, bad("读取备份文件失败，请重试", "file"))
			return
		}
		if e := dst.Close(); e != nil {
			a.fail(w, e)
			return
		}
		out, e := a.Store.RestoreBackup(r.Context(), tmpPath)
		if e != nil {
			a.fail(w, e)
			return
		}
		respond(w, 200, out)
	}))
	mux.HandleFunc("POST /api/v1/admin/reset", a.protected(func(w http.ResponseWriter, r *http.Request) {
		if !a.Limiter.allow(r) {
			w.Header().Set("Retry-After", "900")
			a.fail(w, &Problem{429, "尝试次数过多，请 15 分钟后重试", ""})
			return
		}
		var in struct {
			Password string `json:"password"`
		}
		if e := decode(w, r, &in); e != nil {
			a.fail(w, e)
			return
		}
		who, e := a.identity(r)
		if e != nil {
			a.fail(w, &Problem{401, "请先登录管理后台", ""})
			return
		}
		if e := a.verifyAdminPassword(r, who.Username, in.Password); e != nil {
			a.fail(w, e)
			return
		}
		if e := a.Store.ResetData(r.Context()); e != nil {
			a.fail(w, e)
			return
		}
		respond(w, 200, map[string]bool{"ok": true})
	}))
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		respond(w, 404, map[string]string{"message": "接口不存在"})
	})
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "GET" && r.Method != "HEAD" {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "Method not allowed", 405)
			return
		}
		path := filepath.Join(a.Config.WebDir, filepath.FromSlash(strings.TrimPrefix(r.URL.Path, "/")))
		if info, e := os.Stat(path); e == nil && !info.IsDir() {
			http.ServeFile(w, r, path)
			return
		}
		if r.URL.Path != "/" && r.URL.Path != "/admin" && !strings.HasPrefix(r.URL.Path, "/admin/") {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Cache-Control", "no-cache")
		http.ServeFile(w, r, filepath.Join(a.Config.WebDir, "index.html"))
	})
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: http: data:; font-src 'self'; connect-src 'self' https://api.myip.la https://myip.ipip.net https://api.open-meteo.com https://geocoding-api.open-meteo.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'")
		if strings.HasPrefix(r.URL.Path, "/api/") {
			w.Header().Set("Cache-Control", "no-store")
		}
		if r.Method != "GET" && r.Method != "HEAD" && r.Method != "OPTIONS" {
			origin := r.Header.Get("Origin")
			expected := a.Config.PublicURL
			if expected == "" {
				scheme := "http"
				if r.TLS != nil {
					scheme = "https"
				}
				expected = scheme + "://" + r.Host
			}
			if (origin != "" && origin != expected) || r.Header.Get("Sec-Fetch-Site") == "cross-site" {
				a.fail(w, &Problem{403, "请求来源不被允许", ""})
				return
			}
		}
		mux.ServeHTTP(w, r)
	})
}
