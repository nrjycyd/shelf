package app

import (
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"fmt"
	"golang.org/x/crypto/bcrypt"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

func randomToken(n int) string {
	b := make([]byte, n)
	if _, e := rand.Read(b); e != nil {
		panic(e)
	}
	return hex.EncodeToString(b)
}
func digest(v string) string { h := sha256.Sum256([]byte(v)); return hex.EncodeToString(h[:]) }
func (s *Store) CreateAdmin(username, password string) error {
	username = strings.TrimSpace(username)
	if !textOK(username, 1, 40) || strings.ContainsAny(username, " \t\n") {
		return fmt.Errorf("username must be 1–40 characters without whitespace")
	}
	if len(password) < 12 || len(password) > 72 {
		return fmt.Errorf("password must be 12–72 bytes")
	}
	h, e := bcrypt.GenerateFromPassword([]byte(password), 12)
	if e != nil {
		return e
	}
	_, e = s.DB.Exec("INSERT INTO users(id,username,password_hash) VALUES(?,?,?)", randomToken(16), username, string(h))
	return dbError(e)
}

type Identity struct {
	Username string `json:"username"`
	CSRF     string `json:"csrf"`
}
type attempt struct {
	Count int
	Until time.Time
}
type limiter struct {
	mu    sync.Mutex
	items map[string]attempt
}

func (l *limiter) allow(r *http.Request) bool {
	ip, _, e := net.SplitHostPort(r.RemoteAddr)
	if e != nil {
		ip = r.RemoteAddr
	}
	now := time.Now()
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.items == nil {
		l.items = map[string]attempt{}
	}
	for k, v := range l.items {
		if now.After(v.Until) {
			delete(l.items, k)
		}
	}
	v := l.items[ip]
	if v.Count >= 10 {
		return false
	}
	if len(l.items) >= 10000 && v.Count == 0 {
		return false
	}
	v.Count++
	if v.Until.IsZero() {
		v.Until = now.Add(15 * time.Minute)
	}
	l.items[ip] = v
	return true
}
func (a *Server) identity(r *http.Request) (Identity, error) {
	var out Identity
	c, e := r.Cookie("shelf_session")
	if e != nil {
		return out, e
	}
	e = a.Store.DB.QueryRowContext(r.Context(), "SELECT u.username,s.csrf FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?", digest(c.Value), time.Now().Unix()).Scan(&out.Username, &out.CSRF)
	return out, e
}
func (a *Server) cookie(w http.ResponseWriter, value string, maxAge int) {
	http.SetCookie(w, &http.Cookie{Name: "shelf_session", Value: value, Path: "/", HttpOnly: true, Secure: a.Config.SecureCookie, SameSite: http.SameSiteStrictMode, MaxAge: maxAge})
}
func (a *Server) login(w http.ResponseWriter, r *http.Request) {
	if !a.Limiter.allow(r) {
		w.Header().Set("Retry-After", "900")
		a.fail(w, &Problem{429, "尝试次数过多，请 15 分钟后重试", ""})
		return
	}
	var in struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if e := decode(w, r, &in); e != nil {
		a.fail(w, e)
		return
	}
	var id, hash string
	e := a.Store.DB.QueryRowContext(r.Context(), "SELECT id,password_hash FROM users WHERE username=?", strings.TrimSpace(in.Username)).Scan(&id, &hash)
	if e != nil && e != sql.ErrNoRows {
		a.fail(w, e)
		return
	}
	if e == sql.ErrNoRows {
		hash = a.DummyHash
	}
	check := bcrypt.CompareHashAndPassword([]byte(hash), []byte(in.Password))
	if e == sql.ErrNoRows || check != nil {
		a.fail(w, &Problem{401, "账号或密码不正确", "password"})
		return
	}
	token, csrf := randomToken(32), randomToken(32)
	tx, e := a.Store.DB.BeginTx(r.Context(), nil)
	if e != nil {
		a.fail(w, e)
		return
	}
	defer tx.Rollback()
	if old, e := r.Cookie("shelf_session"); e == nil {
		if _, e = tx.Exec("DELETE FROM sessions WHERE token_hash=?", digest(old.Value)); e != nil {
			a.fail(w, e)
			return
		}
	}
	if _, e = tx.Exec("DELETE FROM sessions WHERE expires_at<=?", time.Now().Unix()); e == nil {
		_, e = tx.Exec("INSERT INTO sessions(token_hash,user_id,csrf,expires_at) VALUES(?,?,?,?)", digest(token), id, csrf, time.Now().Add(12*time.Hour).Unix())
	}
	if e == nil {
		e = tx.Commit()
	}
	if e != nil {
		a.fail(w, e)
		return
	}
	a.cookie(w, token, 43200)
	respond(w, 200, Identity{strings.TrimSpace(in.Username), csrf})
}

func (s *Store) ResetAdmin(username, password string) error {
	if len(password) < 12 || len(password) > 72 {
		return fmt.Errorf("password must be 12–72 bytes")
	}
	hash, e := bcrypt.GenerateFromPassword([]byte(password), 12)
	if e != nil {
		return e
	}
	tx, e := s.DB.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	var id string
	if e = tx.QueryRow("SELECT id FROM users WHERE username=?", username).Scan(&id); e != nil {
		return fmt.Errorf("administrator does not exist: %w", e)
	}
	if _, e = tx.Exec("UPDATE users SET password_hash=? WHERE id=?", string(hash), id); e != nil {
		return e
	}
	if _, e = tx.Exec("DELETE FROM sessions WHERE user_id=?", id); e != nil {
		return e
	}
	return tx.Commit()
}

// ConfigureAdmin synchronizes an explicitly configured administrator at server startup.
// Identical credentials preserve sessions; changing the password revokes them.
func (s *Store) ConfigureAdmin(username, password string) error {
	if username == "" && password == "" {
		return nil
	}
	username = strings.TrimSpace(username)
	if !textOK(username, 1, 40) || strings.ContainsAny(username, " \t\n\r") {
		return fmt.Errorf("USERNAME must be 1–40 characters without whitespace")
	}
	if len(password) < 12 || len(password) > 72 {
		return fmt.Errorf("PASSWORD must be 12–72 bytes")
	}
	var hash string
	err := s.DB.QueryRow("SELECT password_hash FROM users WHERE username=?", username).Scan(&hash)
	if err == sql.ErrNoRows {
		return s.CreateAdmin(username, password)
	}
	if err != nil {
		return err
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) == nil {
		return nil
	}
	return s.ResetAdmin(username, password)
}

func (a *Server) verifyAdminPassword(r *http.Request, username, password string) error {
	if password == "" {
		return bad("请输入管理员密码", "password")
	}
	var hash string
	e := a.Store.DB.QueryRowContext(r.Context(), "SELECT password_hash FROM users WHERE username=?", username).Scan(&hash)
	if e != nil && e != sql.ErrNoRows {
		return e
	}
	if e == sql.ErrNoRows {
		hash = a.DummyHash
	}
	if e == sql.ErrNoRows || bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) != nil {
		return &Problem{403, "管理员密码不正确", "password"}
	}
	return nil
}
