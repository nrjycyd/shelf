package app

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/binary"
	"encoding/json"
	"image"
	"image/color"
	"image/png"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"os"
	"path/filepath"
	"strings"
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

func testICOWithPNG(t *testing.T, pngBytes []byte) []byte {
	t.Helper()
	buf := make([]byte, 22+len(pngBytes))
	binary.LittleEndian.PutUint16(buf[0:2], 0)
	binary.LittleEndian.PutUint16(buf[2:4], 1)
	binary.LittleEndian.PutUint16(buf[4:6], 1)
	buf[6] = 32
	buf[7] = 32
	binary.LittleEndian.PutUint32(buf[14:18], uint32(len(pngBytes)))
	binary.LittleEndian.PutUint32(buf[18:22], 22)
	copy(buf[22:], pngBytes)
	return buf
}

func TestFetchIconFromURLAndSSRF(t *testing.T) {
	s := testStore(t)
	if e := s.CreateAdmin("admin", "test-password-long"); e != nil {
		t.Fatal(e)
	}
	png64 := testPNG(t, 64)
	icoBytes := testICOWithPNG(t, testPNG(t, 32))
	remote := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/html":
			w.Header().Set("Content-Type", "text/html")
			_, _ = w.Write([]byte(`<html><head><link rel="icon" href="/skip.svg" type="image/svg+xml"><link rel="apple-touch-icon" sizes="180x180" href="/apple.png"></head></html>`))
		case "/apple.png":
			w.Header().Set("Content-Type", "image/png")
			_, _ = w.Write(png64)
		case "/ico-only":
			w.Header().Set("Content-Type", "text/html")
			_, _ = w.Write([]byte(`<html><head></head></html>`))
		case "/favicon.ico":
			w.Header().Set("Content-Type", "image/x-icon")
			_, _ = w.Write(icoBytes)
		case "/svg-only":
			w.Header().Set("Content-Type", "text/html")
			_, _ = w.Write([]byte(`<html><head><link rel="icon" href="/only.svg"></head></html>`))
		case "/manifest-page":
			w.Header().Set("Content-Type", "text/html")
			_, _ = w.Write([]byte(`<html><head><link rel="manifest" href="/site.webmanifest"></head></html>`))
		case "/site.webmanifest":
			w.Header().Set("Content-Type", "application/manifest+json")
			_, _ = w.Write([]byte(`{"icons":[{"src":"/icon-192.png","sizes":"192x192","type":"image/png"}]}`))
		case "/icon-192.png":
			w.Header().Set("Content-Type", "image/png")
			_, _ = w.Write(png64)
		case "/only.svg":
			w.Header().Set("Content-Type", "image/svg+xml")
			_, _ = w.Write([]byte(`<svg xmlns="http://www.w3.org/2000/svg"></svg>`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer remote.Close()

	srv := NewServer(s, Config{DataDir: filepath.Dir(s.Path)})
	srv.IconClient = remote.Client()
	h := srv.Handler()

	login := request(t, h, "POST", "/api/v1/auth/login", map[string]string{"username": "admin", "password": "test-password-long"}, nil, "", "")
	cookie := login.Result().Cookies()[0]
	var who Identity
	if e := json.Unmarshal(login.Body.Bytes(), &who); e != nil {
		t.Fatal(e)
	}

	if w := request(t, h, "POST", "/api/v1/admin/icons/fetch", map[string]string{"url": remote.URL + "/html"}, nil, "", ""); w.Code != 401 {
		t.Fatalf("anonymous fetch allowed: %d", w.Code)
	}
	if w := request(t, h, "POST", "/api/v1/admin/icons/fetch", map[string]string{"url": remote.URL + "/html"}, cookie, "", ""); w.Code != 403 {
		t.Fatalf("CSRF-free fetch allowed: %d", w.Code)
	}

	w := request(t, h, "POST", "/api/v1/admin/icons/fetch", map[string]string{"url": remote.URL + "/html"}, cookie, who.CSRF, "")
	if w.Code != 200 {
		t.Fatalf("fetch html icon: %d %s", w.Code, w.Body.String())
	}
	var out struct {
		URL    string `json:"url"`
		Width  int    `json:"width"`
		Height int    `json:"height"`
	}
	if e := json.Unmarshal(w.Body.Bytes(), &out); e != nil {
		t.Fatal(e)
	}
	if out.Width != 64 || out.URL == "" {
		t.Fatalf("unexpected fetched icon: %+v", out)
	}
	asset := request(t, h, "GET", out.URL, nil, nil, "", "")
	if asset.Code != 200 || !bytes.Equal(asset.Body.Bytes(), png64) {
		t.Fatalf("cached icon mismatch: %d", asset.Code)
	}

	wICO := request(t, h, "POST", "/api/v1/admin/icons/fetch", map[string]string{"url": remote.URL + "/ico-only"}, cookie, who.CSRF, "")
	if wICO.Code != 200 {
		t.Fatalf("fetch favicon.ico fallback: %d %s", wICO.Code, wICO.Body.String())
	}

	wManifest := request(t, h, "POST", "/api/v1/admin/icons/fetch", map[string]string{"url": remote.URL + "/manifest-page"}, cookie, who.CSRF, "")
	if wManifest.Code != 200 {
		t.Fatalf("fetch manifest icon: %d %s", wManifest.Code, wManifest.Body.String())
	}
	var manifestOut struct {
		URL    string `json:"url"`
		Width  int    `json:"width"`
		Source string `json:"source"`
	}
	if e := json.Unmarshal(wManifest.Body.Bytes(), &manifestOut); e != nil {
		t.Fatal(e)
	}
	if manifestOut.Width != 64 || !strings.HasSuffix(manifestOut.Source, "/icon-192.png") {
		t.Fatalf("unexpected manifest icon: %+v", manifestOut)
	}

	// Verify SSRF IP filter rejects private/loopback/link-local/CGNAT addresses and allows public IPs.
	for _, tc := range []struct {
		addr string
		ok   bool
	}{
		{"127.0.0.1", false},
		{"10.0.0.1", false},
		{"172.16.0.1", false},
		{"192.168.1.1", false},
		{"169.254.169.254", false},
		{"100.64.0.1", false},
		{"::1", false},
		{"fe80::1", false},
		{"1.1.1.1", true},
		{"8.8.8.8", true},
	} {
		ip := netip.MustParseAddr(tc.addr)
		if isPublicIP(ip) != tc.ok {
			t.Fatalf("isPublicIP(%s) = %v, want %v", tc.addr, isPublicIP(ip), tc.ok)
		}
	}

	// Production default client must refuse loopback httptest URLs.
	prod := NewServer(s, Config{DataDir: filepath.Dir(s.Path)}).Handler()
	blocked := request(t, prod, "POST", "/api/v1/admin/icons/fetch", map[string]string{"url": remote.URL + "/html"}, cookie, who.CSRF, "")
	if blocked.Code != 422 {
		t.Fatalf("expected SSRF block (422), got %d %s", blocked.Code, blocked.Body.String())
	}
}

func TestSettingsCustomLogo(t *testing.T) {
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

	// Upload a raster logo via the shared icon upload endpoint.
	upload := iconRequest(t, h, testPNG(t, 32), cookie, who.CSRF)
	if upload.Code != 200 {
		t.Fatalf("upload logo: %d %s", upload.Code, upload.Body.String())
	}
	var uploaded struct {
		URL string `json:"url"`
	}
	if e := json.Unmarshal(upload.Body.Bytes(), &uploaded); e != nil {
		t.Fatal(e)
	}

	// Reject javascript: scheme and missing local icon asset.
	badScheme := request(t, h, "PUT", "/api/v1/admin/settings", Settings{
		Name:        "拾页",
		Description: "工作台",
		Footer:      "页脚",
		Logo:        "javascript:alert(1)",
		Version:     1,
	}, cookie, who.CSRF, "")
	if badScheme.Code != 400 {
		t.Fatalf("expected 400 for javascript logo, got %d", badScheme.Code)
	}
	missingAsset := request(t, h, "PUT", "/api/v1/admin/settings", Settings{
		Name:        "拾页",
		Description: "工作台",
		Footer:      "页脚",
		Logo:        "/api/v1/icons/" + strings.Repeat("a", 64),
		Version:     1,
	}, cookie, who.CSRF, "")
	if missingAsset.Code != 400 {
		t.Fatalf("expected 400 for missing asset logo, got %d", missingAsset.Code)
	}

	// Save uploaded logo.
	save := request(t, h, "PUT", "/api/v1/admin/settings", Settings{
		Name:        "拾页",
		Description: "工作台",
		Footer:      "页脚",
		Logo:        uploaded.URL,
		Version:     1,
	}, cookie, who.CSRF, "")
	if save.Code != 200 {
		t.Fatalf("save settings with logo: %d %s", save.Code, save.Body.String())
	}

	// Verify public catalog exposes the custom logo.
	pub := request(t, h, "GET", "/api/v1/catalog", nil, nil, "", "")
	if pub.Code != 200 {
		t.Fatalf("public catalog: %d", pub.Code)
	}
	var cat Catalog
	if e := json.Unmarshal(pub.Body.Bytes(), &cat); e != nil {
		t.Fatal(e)
	}
	if cat.Settings.Logo != uploaded.URL || cat.Settings.Version != 2 {
		t.Fatalf("unexpected settings after logo save: %+v", cat.Settings)
	}

	// Reset logo back to empty (default brand icon).
	reset := request(t, h, "PUT", "/api/v1/admin/settings", Settings{
		Name:        "拾页",
		Description: "工作台",
		Footer:      "页脚",
		Logo:        "",
		Version:     2,
	}, cookie, who.CSRF, "")
	if reset.Code != 200 {
		t.Fatalf("reset settings logo: %d %s", reset.Code, reset.Body.String())
	}
}

func TestCategoryCustomIcons(t *testing.T) {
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

	upload := iconRequest(t, h, testPNG(t, 32), cookie, who.CSRF)
	if upload.Code != 200 {
		t.Fatalf("upload icon: %d %s", upload.Code, upload.Body.String())
	}
	var uploaded struct {
		URL string `json:"url"`
	}
	if e := json.Unmarshal(upload.Body.Bytes(), &uploaded); e != nil {
		t.Fatal(e)
	}

	// Create category with Iconify icon.
	createRes := request(t, h, "POST", "/api/v1/admin/categories", Category{
		Name:      "效率神器",
		Icon:      "Compass",
		IconType:  "iconify",
		IconValue: "Lucide:Rocket",
		Enabled:   true,
	}, cookie, who.CSRF, "")
	if createRes.Code != 200 {
		t.Fatalf("create iconify category: %d %s", createRes.Code, createRes.Body.String())
	}
	var created Category
	if e := json.Unmarshal(createRes.Body.Bytes(), &created); e != nil {
		t.Fatal(e)
	}
	if created.IconType != "iconify" || created.IconValue != "lucide:rocket" {
		t.Fatalf("unexpected iconify category: %+v", created)
	}

	// Update category to uploaded image.
	created.IconType = "image"
	created.IconValue = uploaded.URL
	updateRes := request(t, h, "PUT", "/api/v1/admin/categories/"+created.ID, created, cookie, who.CSRF, "")
	if updateRes.Code != 200 {
		t.Fatalf("update image category: %d %s", updateRes.Code, updateRes.Body.String())
	}

	// Reject invalid Iconify name and javascript: URL.
	badIconify := request(t, h, "POST", "/api/v1/admin/categories", Category{
		Name:      "无效图标分类",
		IconType:  "iconify",
		IconValue: "not-valid-name",
		Enabled:   true,
	}, cookie, who.CSRF, "")
	if badIconify.Code != 400 {
		t.Fatalf("expected 400 for invalid iconify, got %d", badIconify.Code)
	}
	badImg := request(t, h, "POST", "/api/v1/admin/categories", Category{
		Name:      "危险链接分类",
		IconType:  "image",
		IconValue: "javascript:alert(1)",
		Enabled:   true,
	}, cookie, who.CSRF, "")
	if badImg.Code != 400 {
		t.Fatalf("expected 400 for javascript image url, got %d", badImg.Code)
	}

	// Verify public catalog exposes iconType and iconValue.
	pub := request(t, h, "GET", "/api/v1/catalog", nil, nil, "", "")
	var cat Catalog
	if e := json.Unmarshal(pub.Body.Bytes(), &cat); e != nil {
		t.Fatal(e)
	}
	var found *Category
	for i := range cat.Categories {
		if cat.Categories[i].ID == created.ID {
			found = &cat.Categories[i]
			break
		}
	}
	if found == nil || found.IconType != "image" || found.IconValue != uploaded.URL {
		t.Fatalf("expected custom image category in catalog, got: %+v", found)
	}
}
