package app

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"image"
	"image/color"
	"image/png"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func testPNG(t *testing.T, width int) []byte {
	t.Helper()
	img := image.NewNRGBA(image.Rect(0, 0, width, 16))
	img.Set(0, 0, color.NRGBA{R: 30, G: 90, B: 220, A: 255})
	var buf bytes.Buffer
	if e := png.Encode(&buf, img); e != nil {
		t.Fatal(e)
	}
	return buf.Bytes()
}
func iconRequest(t *testing.T, h http.Handler, body []byte, cookie *http.Cookie, csrf string) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	writer := multipart.NewWriter(&buf)
	file, e := writer.CreateFormFile("file", "logo.png")
	if e != nil {
		t.Fatal(e)
	}
	if _, e = file.Write(body); e != nil {
		t.Fatal(e)
	}
	writer.Close()
	r := httptest.NewRequest("POST", "http://shelf.test/api/v1/admin/icons", &buf)
	r.Header.Set("Content-Type", writer.FormDataContentType())
	r.Header.Set("X-CSRF-Token", csrf)
	if cookie != nil {
		r.AddCookie(cookie)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}
func TestIconUploadValidationPersistenceAndBackup(t *testing.T) {
	s := testStore(t)
	if e := s.CreateAdmin("admin", "test-password-long"); e != nil {
		t.Fatal(e)
	}
	h := NewServer(s, Config{DataDir: filepath.Dir(s.Path)}).Handler()
	login := request(t, h, "POST", "/api/v1/auth/login", map[string]string{"username": "admin", "password": "test-password-long"}, nil, "", "")
	cookie := login.Result().Cookies()[0]
	var who Identity
	if e := json.Unmarshal(login.Body.Bytes(), &who); e != nil {
		t.Fatal(e)
	}
	pngBytes := testPNG(t, 16)
	if w := iconRequest(t, h, pngBytes, nil, ""); w.Code != 401 {
		t.Fatal("anonymous upload allowed")
	}
	if w := iconRequest(t, h, pngBytes, cookie, ""); w.Code != 403 {
		t.Fatal("CSRF-free upload allowed")
	}
	for _, body := range [][]byte{[]byte(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`), []byte("not an image"), make([]byte, maxIconBytes+1), testPNG(t, 2049)} {
		if w := iconRequest(t, h, body, cookie, who.CSRF); w.Code != 400 {
			t.Fatalf("invalid image accepted: %d %s", w.Code, w.Body.String())
		}
	}
	uploaded := iconRequest(t, h, pngBytes, cookie, who.CSRF)
	if uploaded.Code != 200 {
		t.Fatalf("upload: %d %s", uploaded.Code, uploaded.Body.String())
	}
	var out struct {
		URL string `json:"url"`
	}
	if e := json.Unmarshal(uploaded.Body.Bytes(), &out); e != nil {
		t.Fatal(e)
	}
	if w := iconRequest(t, h, pngBytes, cookie, who.CSRF); w.Code != 200 {
		t.Fatal(w.Body.String())
	}
	var count int
	if e := s.DB.QueryRow("SELECT COUNT(*) FROM icon_assets").Scan(&count); e != nil || count != 1 {
		t.Fatal("identical uploads not deduplicated")
	}
	site := catalog(t, s, false).Sites[0]
	site.IconType = "image"
	site.IconValue = out.URL
	if _, e := s.SaveSite(context.Background(), site, false); e != nil {
		t.Fatal(e)
	}
	asset := request(t, h, "GET", out.URL, nil, nil, "", "")
	if asset.Code != 200 || !bytes.Equal(asset.Body.Bytes(), pngBytes) || asset.Header().Get("Content-Type") != "image/png" {
		t.Fatalf("asset delivery: %d", asset.Code)
	}
	if asset.Header().Get("Cache-Control") != "public, max-age=31536000, immutable" {
		t.Fatal("immutable cache missing")
	}
	r := httptest.NewRequest("GET", "http://shelf.test"+out.URL, nil)
	r.Header.Set("If-None-Match", asset.Header().Get("ETag"))
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 304 {
		t.Fatal("ETag validation missing")
	}
	destination := filepath.Join(t.TempDir(), "backup.db")
	if e := s.Backup(context.Background(), destination); e != nil {
		t.Fatal(e)
	}
	dir := t.TempDir()
	b, e := os.ReadFile(destination)
	if e != nil {
		t.Fatal(e)
	}
	if e = os.WriteFile(filepath.Join(dir, "shelf.db"), b, 0600); e != nil {
		t.Fatal(e)
	}
	restored, e := Open(dir)
	if e != nil {
		t.Fatal(e)
	}
	defer restored.DB.Close()
	var restoredBytes []byte
	if e = restored.DB.QueryRow("SELECT content FROM icon_assets").Scan(&restoredBytes); e != nil || !bytes.Equal(restoredBytes, pngBytes) {
		t.Fatal("backup did not preserve uploaded icon")
	}
	found := false
	for _, v := range catalog(t, restored, true).Sites {
		if v.ID == site.ID && v.IconType == "image" && v.IconValue == out.URL {
			found = true
		}
	}
	if !found {
		t.Fatal("backup lost site icon reference")
	}
}
func TestIconSourcesAndLegacyMigration(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	for _, tc := range []struct {
		kind, value string
		valid       bool
	}{{"iconify", "Simple-Icons:GitHub", true}, {"iconify", "logos:google-gmail", true}, {"iconify", "tel:12345", false}, {"iconify", "https://example.test/a.svg", false}, {"image", "https://example.test/a.svg", true}, {"image", "javascript:alert(1)", false}, {"image", "data:image/svg+xml;base64,AA", false}, {"image", "//example.test/a.png", false}, {"image", "/api/v1/icons/" + string(bytes.Repeat([]byte("a"), 64)), false}, {"invalid", "", false}, {"favicon", "", true}, {"text", "", true}} {
		site := catalog(t, s, false).Sites[0]
		site.IconType = tc.kind
		site.IconValue = tc.value
		_, e := s.SaveSite(ctx, site, false)
		if (e == nil) != tc.valid {
			t.Fatalf("%s %s valid=%v: %v", tc.kind, tc.value, tc.valid, e)
		}
	}
	dir := t.TempDir()
	db, e := sql.Open("sqlite", filepath.Join(dir, "shelf.db"))
	if e != nil {
		t.Fatal(e)
	}
	old, e := migrations.ReadFile("migrations/001_initial.sql")
	if e != nil {
		t.Fatal(e)
	}
	_, e = db.Exec(string(old) + `;CREATE TABLE schema_migrations(version TEXT PRIMARY KEY,applied_at TEXT);INSERT INTO schema_migrations VALUES('001_initial.sql',CURRENT_TIMESTAMP);INSERT INTO categories(id,name) VALUES('legacy','Legacy');INSERT INTO sites(id,category_id,name,description,url,color,icon,status) VALUES('old','legacy','Old','keep me','https://legacy.test/','#123456','Github','published');`)
	if e != nil {
		t.Fatal(e)
	}
	db.Close()
	migrated, e := Open(dir)
	if e != nil {
		t.Fatal(e)
	}
	defer migrated.DB.Close()
	sites := catalog(t, migrated, false).Sites
	if len(sites) != 1 || sites[0].IconType != "builtin" || sites[0].Icon != "Github" || sites[0].Description != "keep me" {
		t.Fatal("migration changed existing catalog or icon")
	}
}
