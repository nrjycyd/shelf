package app

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func testStore(t *testing.T) *Store {
	t.Helper()
	s, e := Open(t.TempDir())
	if e != nil {
		t.Fatal(e)
	}
	t.Cleanup(func() { s.DB.Close() })
	return s
}
func catalog(t *testing.T, s *Store, public bool) Catalog {
	t.Helper()
	c, e := s.Catalog(context.Background(), public)
	if e != nil {
		t.Fatal(e)
	}
	return c
}
func TestPersistenceAndBackup(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	s, e := Open(dir)
	if e != nil {
		t.Fatal(e)
	}
	c := catalog(t, s, false)
	if len(c.Sites) != 32 || len(c.Categories) < 20 {
		t.Fatalf("unexpected seed: %d sites %d categories", len(c.Sites), len(c.Categories))
	}
	v := c.Sites[0]
	v.Name = "persisted edit"
	saved, e := s.SaveSite(ctx, v, false)
	if e != nil {
		t.Fatal(e)
	}
	dest := filepath.Join(t.TempDir(), "snapshot.db")
	if e = s.Backup(ctx, dest); e != nil {
		t.Fatal(e)
	}
	if e = s.Backup(ctx, dest); e == nil {
		t.Fatal("backup overwrote existing file")
	}
	if e = s.DB.Close(); e != nil {
		t.Fatal(e)
	}
	s, e = Open(dir)
	if e != nil {
		t.Fatal(e)
	}
	defer s.DB.Close()
	c = catalog(t, s, false)
	if len(c.Sites) != 32 {
		t.Fatal("seed duplicated")
	}
	found := false
	for _, site := range c.Sites {
		if site.ID == saved.ID && site.Name == saved.Name && site.Version == saved.Version {
			found = true
		}
	}
	if !found {
		t.Fatal("edit lost on restart")
	}
	restore := t.TempDir()
	body, e := os.ReadFile(dest)
	if e != nil {
		t.Fatal(e)
	}
	if e = os.WriteFile(filepath.Join(restore, "shelf.db"), body, 0600); e != nil {
		t.Fatal(e)
	}
	restored, e := Open(restore)
	if e != nil {
		t.Fatal(e)
	}
	defer restored.DB.Close()
	rc := catalog(t, restored, false)
	if len(rc.Sites) != len(c.Sites) {
		t.Fatal("restore lost records")
	}
	for _, site := range rc.Sites {
		if site.ID == saved.ID && site.Name != saved.Name {
			t.Fatal("backup contains stale data")
		}
	}
	if _, e = s.DB.Exec("INSERT INTO schema_migrations(version) VALUES('999_future.sql')"); e != nil {
		t.Fatal(e)
	}
	s.DB.Close()
	if newer, e := Open(dir); e == nil {
		newer.DB.Close()
		t.Fatal("older app accepted unknown migration")
	}
}
func TestCatalogVisibilityValidationAndConflicts(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	c := catalog(t, s, false)
	var parent Category
	for _, v := range c.Categories {
		if v.ID == "category-1" {
			parent = v
		}
	}
	parent.Enabled = false
	if _, e := s.SaveCategory(ctx, parent, false); e != nil {
		t.Fatal(e)
	}
	public := catalog(t, s, true)
	for _, site := range public.Sites {
		if site.ID == "chatgpt" || site.ID == "perplexity" {
			t.Fatal("parent visibility leaked website")
		}
	}
	if e := s.DeleteCategory(ctx, parent.ID, parent.Version+1); e == nil {
		t.Fatal("deleted occupied category")
	}
	var child Category
	for _, v := range c.Categories {
		if v.ParentID == parent.ID {
			child = v
			break
		}
	}
	if _, e := s.SaveCategory(ctx, Category{Name: "third level", ParentID: child.ID, Enabled: true}, true); e == nil {
		t.Fatal("accepted third level")
	}
	site := c.Sites[0]
	site.URL = "javascript:alert(1)"
	if _, e := s.SaveSite(ctx, site, false); e == nil {
		t.Fatal("accepted unsafe URL")
	}
	site = c.Sites[0]
	site.Name = "updated"
	if _, e := s.SaveSite(ctx, site, false); e != nil {
		t.Fatal(e)
	}
	if _, e := s.SaveSite(ctx, site, false); e == nil {
		t.Fatal("stale edit overwrote changes")
	}
	fresh := Site{Name: "New", Description: "a website", URL: "https://example.test/", CategoryID: parent.ID, Color: "#123456", Status: "draft"}
	created, e := s.SaveSite(ctx, fresh, true)
	if e != nil {
		t.Fatal(e)
	}
	if _, e = s.SaveSite(ctx, Site{Name: "NoDesc", Description: "", URL: "https://nodesc.example.test/", CategoryID: parent.ID, Color: "#123456", Status: "published"}, true); e != nil {
		t.Fatalf("empty description should be allowed: %v", e)
	}
	if _, e = s.SaveSite(ctx, fresh, true); e == nil {
		t.Fatal("accepted duplicate URL")
	}
	for _, v := range catalog(t, s, true).Sites {
		if v.ID == created.ID {
			t.Fatal("draft leaked")
		}
	}
}
func TestBatchAtomicityAndOrdering(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	c := catalog(t, s, false)
	first, second := c.Sites[0], c.Sites[1]
	e := s.BatchSites(ctx, Batch{Action: "delete", Items: []Ref{{first.ID, first.Version}, {second.ID, 999}}})
	if e == nil {
		t.Fatal("stale batch succeeded")
	}
	if len(catalog(t, s, false).Sites) != len(c.Sites) {
		t.Fatal("batch partially committed")
	}
	var group []Site
	for _, site := range c.Sites {
		if site.CategoryID == "category-1-1" {
			group = append(group, site)
		}
	}
	refs := []Ref{}
	for i := len(group) - 1; i >= 0; i-- {
		refs = append(refs, Ref{group[i].ID, group[i].Version})
	}
	if e = s.BatchSites(ctx, Batch{Action: "reorder", CategoryID: "category-1-1", Items: refs}); e != nil {
		t.Fatal(e)
	}
	ordered := catalog(t, s, false)
	index := 0
	for _, site := range ordered.Sites {
		if site.CategoryID == "category-1-1" {
			if site.ID != refs[index].ID {
				t.Fatal("site order incorrect")
			}
			index++
		}
	}
	parents := []string{}
	groups := map[string][]Ref{}
	for _, v := range c.Categories {
		if _, ok := groups[v.ParentID]; !ok {
			parents = append(parents, v.ParentID)
		}
		groups[v.ParentID] = append(groups[v.ParentID], Ref{v.ID, v.Version})
	}
	order := CategoryOrder{}
	for _, parent := range parents {
		items := groups[parent]
		for i, j := 0, len(items)-1; i < j; i, j = i+1, j-1 {
			items[i], items[j] = items[j], items[i]
		}
		order.Groups = append(order.Groups, Batch{ParentID: parent, Items: items})
	}
	order.Groups[len(order.Groups)-1].Items[0].Version = 999
	if e = s.ReorderCategories(ctx, order); e == nil {
		t.Fatal("stale category order succeeded")
	}
	after := catalog(t, s, false)
	for i, v := range after.Categories {
		if v.ID != c.Categories[i].ID || v.Version != c.Categories[i].Version {
			t.Fatal("category ordering partially committed")
		}
	}
	order.Groups[len(order.Groups)-1].Items[0].Version = 1
	if e = s.ReorderCategories(ctx, order); e != nil {
		t.Fatal(e)
	}
}
func request(t *testing.T, h http.Handler, method, path string, body any, cookie *http.Cookie, csrf, origin string) *httptest.ResponseRecorder {
	t.Helper()
	var data io.Reader
	if body != nil {
		b, e := json.Marshal(body)
		if e != nil {
			t.Fatal(e)
		}
		data = bytes.NewReader(b)
	}
	r := httptest.NewRequest(method, "http://shelf.test"+path, data)
	r.Header.Set("Content-Type", "application/json")
	if origin != "" {
		r.Header.Set("Origin", origin)
	}
	if cookie != nil {
		r.AddCookie(cookie)
	}
	if csrf != "" {
		r.Header.Set("X-CSRF-Token", csrf)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}
func TestHTTPAuthenticationAndAdminCRUD(t *testing.T) {
	s := testStore(t)
	if e := s.CreateAdmin("admin", "test-password-long"); e != nil {
		t.Fatal(e)
	}
	a := NewServer(s, Config{PublicURL: "http://shelf.test", DataDir: filepath.Dir(s.Path), SecureCookie: true})
	h := a.Handler()
	if w := request(t, h, "GET", "/api/v1/admin/catalog", nil, nil, "", ""); w.Code != 401 {
		t.Fatalf("unauthorized=%d", w.Code)
	}
	loginBody := map[string]string{"username": "admin", "password": "test-password-long"}
	if w := request(t, h, "POST", "/api/v1/auth/login", loginBody, nil, "", "https://evil.test"); w.Code != 403 {
		t.Fatalf("cross-origin login=%d", w.Code)
	}
	w := request(t, h, "POST", "/api/v1/auth/login", loginBody, nil, "", "http://shelf.test")
	if w.Code != 200 {
		t.Fatalf("login=%d %s", w.Code, w.Body.String())
	}
	cookies := w.Result().Cookies()
	if len(cookies) != 1 || !cookies[0].HttpOnly || !cookies[0].Secure || cookies[0].SameSite != http.SameSiteStrictMode {
		t.Fatal("session cookie flags missing")
	}
	cookie := cookies[0]
	var identity Identity
	if e := json.Unmarshal(w.Body.Bytes(), &identity); e != nil {
		t.Fatal(e)
	}
	site := Site{Name: "HTTP test", Description: "integration", URL: "https://http.example/", CategoryID: "category-1", Color: "#123456", Status: "published"}
	if w = request(t, h, "POST", "/api/v1/admin/sites", site, cookie, "", "http://shelf.test"); w.Code != 403 {
		t.Fatalf("missing csrf=%d", w.Code)
	}
	if w = request(t, h, "POST", "/api/v1/admin/sites", site, cookie, identity.CSRF, "https://evil.test"); w.Code != 403 {
		t.Fatalf("cross-origin write=%d", w.Code)
	}
	w = request(t, h, "POST", "/api/v1/admin/sites", site, cookie, identity.CSRF, "http://shelf.test")
	if w.Code != 200 {
		t.Fatalf("create=%d %s", w.Code, w.Body.String())
	}
	var created Site
	if e := json.Unmarshal(w.Body.Bytes(), &created); e != nil {
		t.Fatal(e)
	}
	created.Name = "HTTP updated"
	w = request(t, h, "PUT", "/api/v1/admin/sites/"+created.ID, created, cookie, identity.CSRF, "")
	if w.Code != 200 {
		t.Fatalf("update=%d %s", w.Code, w.Body.String())
	}
	w = request(t, h, "PUT", "/api/v1/admin/sites/"+created.ID, created, cookie, identity.CSRF, "")
	if w.Code != 409 {
		t.Fatalf("stale update=%d", w.Code)
	}
	w = request(t, h, "POST", "/api/v1/admin/sites/batch", Batch{Action: "delete", Items: []Ref{{created.ID, 2}}}, cookie, identity.CSRF, "")
	if w.Code != 200 {
		t.Fatalf("delete=%d %s", w.Code, w.Body.String())
	}
	w = request(t, h, "POST", "/api/v1/admin/backup", nil, cookie, identity.CSRF, "")
	if w.Code != 200 || !bytes.HasPrefix(w.Body.Bytes(), []byte("SQLite format 3")) {
		t.Fatalf("backup=%d", w.Code)
	}
	if w = request(t, h, "POST", "/api/v1/auth/logout", map[string]any{}, cookie, identity.CSRF, ""); w.Code != 200 {
		t.Fatalf("logout=%d", w.Code)
	}
	if w = request(t, h, "GET", "/api/v1/auth/me", nil, cookie, "", ""); w.Code != 401 {
		t.Fatal("logout failed to revoke session")
	}
	w = request(t, h, "POST", "/api/v1/auth/login", loginBody, nil, "", "")
	cookie = w.Result().Cookies()[0]
	if _, e := s.DB.Exec("UPDATE sessions SET expires_at=?", time.Now().Add(-time.Minute).Unix()); e != nil {
		t.Fatal(e)
	}
	if w = request(t, h, "GET", "/api/v1/auth/me", nil, cookie, "", ""); w.Code != 401 {
		t.Fatal("expired session accepted")
	}
}
func TestLoginRateLimit(t *testing.T) {
	s := testStore(t)
	h := NewServer(s, Config{}).Handler()
	body := map[string]string{"username": "missing", "password": "wrong"}
	for i := 0; i < 10; i++ {
		if w := request(t, h, "POST", "/api/v1/auth/login", body, nil, "", ""); w.Code != 401 {
			t.Fatalf("attempt %d: %d", i, w.Code)
		}
	}
	if w := request(t, h, "POST", "/api/v1/auth/login", body, nil, "", ""); w.Code != 429 {
		t.Fatalf("rate limit=%d", w.Code)
	}
}

func TestLegacyImportIsAtomicAndPreservesID(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	before := catalog(t, s, false)
	oldID := "550e8400-e29b-41d4-a716-446655440000"
	site := Site{ID: oldID, Name: "Legacy site", Description: "from browser", URL: "https://LEGACY.example", CategoryID: "category-1", Color: "#123456", Status: "draft"}
	broken := site
	broken.ID = ""
	broken.URL = "javascript:alert(1)"
	if e := s.ImportSites(ctx, []Site{site, broken}); e == nil {
		t.Fatal("accepted invalid import")
	}
	if len(catalog(t, s, false).Sites) != len(before.Sites) {
		t.Fatal("import partially committed")
	}
	if e := s.ImportSites(ctx, []Site{site}); e != nil {
		t.Fatal(e)
	}
	found := false
	for _, v := range catalog(t, s, false).Sites {
		if v.ID == oldID {
			found = true
			if v.URL != "https://legacy.example/" {
				t.Fatalf("URL not normalized: %s", v.URL)
			}
		}
	}
	if !found {
		t.Fatal("legacy UUID not preserved")
	}
	site.ID = ""
	site.URL = "https://legacy.example/"
	if _, e := s.SaveSite(ctx, site, true); e == nil {
		t.Fatal("canonical duplicate accepted")
	}
}
func TestPasswordResetRevokesSessions(t *testing.T) {
	s := testStore(t)
	if e := s.CreateAdmin("admin", "original-password"); e != nil {
		t.Fatal(e)
	}
	h := NewServer(s, Config{}).Handler()
	w := request(t, h, "POST", "/api/v1/auth/login", map[string]string{"username": "admin", "password": "original-password"}, nil, "", "")
	if w.Code != 200 {
		t.Fatal(w.Body.String())
	}
	cookie := w.Result().Cookies()[0]
	if e := s.ResetAdmin("admin", "replacement-password"); e != nil {
		t.Fatal(e)
	}
	if w = request(t, h, "GET", "/api/v1/auth/me", nil, cookie, "", ""); w.Code != 401 {
		t.Fatal("reset did not revoke session")
	}
	w = request(t, h, "POST", "/api/v1/auth/login", map[string]string{"username": "admin", "password": "original-password"}, nil, "", "")
	if w.Code != 401 {
		t.Fatal("old password remains valid")
	}
	w = request(t, h, "POST", "/api/v1/auth/login", map[string]string{"username": "admin", "password": "replacement-password"}, nil, "", "")
	if w.Code != 200 {
		t.Fatal("new password rejected")
	}
}
func TestHTTPSettingsAndCategoryCRUD(t *testing.T) {
	s := testStore(t)
	if e := s.CreateAdmin("admin", "test-password-long"); e != nil {
		t.Fatal(e)
	}
	web := t.TempDir()
	if e := os.WriteFile(filepath.Join(web, "index.html"), []byte("<!doctype html><title>Shelf</title>"), 0600); e != nil {
		t.Fatal(e)
	}
	h := NewServer(s, Config{WebDir: web}).Handler()
	w := request(t, h, "POST", "/api/v1/auth/login", map[string]string{"username": "admin", "password": "test-password-long"}, nil, "", "")
	cookie := w.Result().Cookies()[0]
	var who Identity
	if e := json.Unmarshal(w.Body.Bytes(), &who); e != nil {
		t.Fatal(e)
	}
	category := Category{Name: "New category", Icon: "Compass", Enabled: true}
	w = request(t, h, "POST", "/api/v1/admin/categories", category, cookie, who.CSRF, "")
	if w.Code != 200 {
		t.Fatal(w.Body.String())
	}
	if e := json.Unmarshal(w.Body.Bytes(), &category); e != nil {
		t.Fatal(e)
	}
	category.Name = "Renamed"
	w = request(t, h, "PUT", "/api/v1/admin/categories/"+category.ID, category, cookie, who.CSRF, "")
	if w.Code != 200 {
		t.Fatal(w.Body.String())
	}
	w = request(t, h, "DELETE", "/api/v1/admin/categories/"+category.ID, map[string]int{"version": 2}, cookie, who.CSRF, "")
	if w.Code != 200 {
		t.Fatal(w.Body.String())
	}
	settings := catalog(t, s, false).Settings
	settings.Name = "My Shelf"
	w = request(t, h, "PUT", "/api/v1/admin/settings", settings, cookie, who.CSRF, "")
	if w.Code != 200 {
		t.Fatal(w.Body.String())
	}
	if catalog(t, s, true).Settings.Name != "My Shelf" {
		t.Fatal("settings not public")
	}
	for _, path := range []string{"/", "/admin", "/admin/sites"} {
		if w = request(t, h, "GET", path, nil, nil, "", ""); w.Code != 200 || !bytes.Contains(w.Body.Bytes(), []byte("<title>Shelf</title>")) {
			t.Fatalf("SPA %s failed: %d", path, w.Code)
		}
	}
	if w = request(t, h, "GET", "/api/v1/not-real", nil, nil, "", ""); w.Code != 404 || w.Header().Get("Content-Type") != "application/json; charset=utf-8" {
		t.Fatal("unknown API fell through to SPA")
	}
}
