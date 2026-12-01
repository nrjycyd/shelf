package app

import (
	"bytes"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	_ "golang.org/x/image/webp"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
)

const maxIconBytes = 2 << 20

var iconifyPattern = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*:[a-z0-9]+(?:-[a-z0-9]+)*$`)
var assetPattern = regexp.MustCompile(`^/api/v1/icons/([a-f0-9]{64})$`)

func validateSiteIcon(tx *sql.Tx, v *Site) error {
	v.IconValue = strings.TrimSpace(v.IconValue)
	if v.IconType == "" {
		v.IconType = "text"
		if v.Icon != "" {
			v.IconType = "builtin"
		}
	}
	switch v.IconType {
	case "builtin":
		if v.Icon == "" {
			return bad("请选择内置图标", "icon")
		}
		v.IconValue = ""
	case "text", "favicon":
		v.IconValue = ""
	case "iconify":
		v.IconValue = strings.ToLower(v.IconValue)
		if len(v.IconValue) > 150 || !iconifyPattern.MatchString(v.IconValue) || !regexp.MustCompile(`[a-z]`).MatchString(strings.SplitN(v.IconValue, ":", 2)[1]) {
			return bad("请输入 Iconify 图标名，例如 simple-icons:github", "iconValue")
		}
	case "image":
		if match := assetPattern.FindStringSubmatch(v.IconValue); match != nil {
			var count int
			if e := tx.QueryRow("SELECT COUNT(*) FROM icon_assets WHERE id=?", match[1]).Scan(&count); e != nil {
				return e
			}
			if count == 0 {
				return bad("上传的图标不存在，请重新上传", "iconValue")
			}
			return nil
		}
		u, e := url.Parse(v.IconValue)
		if e != nil || u.Hostname() == "" || u.User != nil || (u.Scheme != "http" && u.Scheme != "https") || len(v.IconValue) > 2048 {
			return bad("请输入 http(s) 图片链接，或上传本地图片", "iconValue")
		}
	default:
		return bad("请选择有效的图标来源", "iconType")
	}
	return nil
}
func (a *Server) uploadIcon(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxIconBytes+(64<<10))
	if e := r.ParseMultipartForm(maxIconBytes); e != nil {
		a.fail(w, bad("图片不得超过 2 MB，请选择 PNG、JPEG、GIF 或 WebP", "file"))
		return
	}
	if r.MultipartForm != nil {
		defer r.MultipartForm.RemoveAll()
	}
	file, _, e := r.FormFile("file")
	if e != nil {
		a.fail(w, bad("请选择需要上传的图片", "file"))
		return
	}
	defer file.Close()
	body, e := io.ReadAll(io.LimitReader(file, maxIconBytes+1))
	if e != nil {
		a.fail(w, e)
		return
	}
	if len(body) > maxIconBytes {
		a.fail(w, bad("图片不得超过 2 MB", "file"))
		return
	}
	config, format, e := image.DecodeConfig(bytes.NewReader(body))
	mime := map[string]string{"png": "image/png", "jpeg": "image/jpeg", "gif": "image/gif", "webp": "image/webp"}[format]
	if e != nil || mime == "" || config.Width < 1 || config.Height < 1 || config.Width > 2048 || config.Height > 2048 {
		a.fail(w, bad("请选择有效的 PNG、JPEG、GIF 或 WebP，尺寸不超过 2048×2048", "file"))
		return
	}
	if _, _, e = image.Decode(bytes.NewReader(body)); e != nil {
		a.fail(w, bad("无法读取图片，请重新导出后上传", "file"))
		return
	}
	sum := sha256.Sum256(body)
	id := hex.EncodeToString(sum[:])
	if _, e = a.Store.DB.ExecContext(r.Context(), "INSERT INTO icon_assets(id,content_type,content) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING", id, mime, body); e != nil {
		a.fail(w, e)
		return
	}
	respond(w, 200, map[string]any{"url": "/api/v1/icons/" + id, "width": config.Width, "height": config.Height})
}
func (a *Server) serveIcon(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !assetPattern.MatchString("/api/v1/icons/" + id) {
		http.NotFound(w, r)
		return
	}
	var content []byte
	var mime string
	e := a.Store.DB.QueryRowContext(r.Context(), "SELECT content_type,content FROM icon_assets WHERE id=?", id).Scan(&mime, &content)
	if errors.Is(e, sql.ErrNoRows) {
		http.NotFound(w, r)
		return
	}
	if e != nil {
		a.fail(w, e)
		return
	}
	w.Header().Set("Content-Type", mime)
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	w.Header().Set("ETag", `"`+id+`"`)
	http.ServeContent(w, r, id, time.Time{}, bytes.NewReader(content))
}
