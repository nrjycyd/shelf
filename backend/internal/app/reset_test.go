package app

import (
	"bytes"
	"context"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
)

func TestResetDataRequiresAdminPassword(t *testing.T) {
	store := testStore(t)
	if e := store.CreateAdmin("admin", "test-password-long"); e != nil {
		t.Fatal(e)
	}
	h := NewServer(store, Config{DataDir: filepath.Dir(store.Path)}).Handler()
	ctx := context.Background()

	// Seed a custom icon asset and customized settings to verify full cleanup.
	if _, e := store.DB.ExecContext(ctx, "INSERT INTO icon_assets(id,content_type,content) VALUES(?,?,?)", "deadbeef", "image/png", []byte("pngdata")); e != nil {
		t.Fatal(e)
	}
	if _, e := store.DB.ExecContext(ctx, "UPDATE settings SET name='自定义站点',description='自定义描述',footer='自定义页脚',logo='/api/v1/icons/deadbeef',widgets='{\"weather\":{\"enabled\":false,\"slot\":\"right\",\"mode\":\"city\",\"city\":\"上海\"}}' WHERE id=1"); e != nil {
		t.Fatal(e)
	}

	// Unauthenticated request -> 401
	unauth := request(t, h, "POST", "/api/v1/admin/reset", map[string]string{"password": "test-password-long"}, nil, "", "")
	if unauth.Code != 401 {
		t.Fatalf("expected 401 unauthenticated, got %d", unauth.Code)
	}

	// Login as admin
	login := request(t, h, "POST", "/api/v1/auth/login", map[string]string{"username": "admin", "password": "test-password-long"}, nil, "", "")
	if login.Code != 200 {
		t.Fatalf("login failed: %d %s", login.Code, login.Body.String())
	}
	cookie := login.Result().Cookies()[0]
	var who Identity
	if e := json.Unmarshal(login.Body.Bytes(), &who); e != nil {
		t.Fatal(e)
	}

	// Missing CSRF -> 403
	noCSRF := request(t, h, "POST", "/api/v1/admin/reset", map[string]string{"password": "test-password-long"}, cookie, "", "")
	if noCSRF.Code != 403 {
		t.Fatalf("expected 403 without CSRF, got %d", noCSRF.Code)
	}

	// Empty password -> 400
	emptyPw := request(t, h, "POST", "/api/v1/admin/reset", map[string]string{"password": ""}, cookie, who.CSRF, "")
	if emptyPw.Code != 400 {
		t.Fatalf("expected 400 empty password, got %d %s", emptyPw.Code, emptyPw.Body.String())
	}

	// Wrong password -> 403 and data must remain untouched
	wrongPw := request(t, h, "POST", "/api/v1/admin/reset", map[string]string{"password": "wrong-password-123"}, cookie, who.CSRF, "")
	if wrongPw.Code != 403 {
		t.Fatalf("expected 403 wrong password, got %d %s", wrongPw.Code, wrongPw.Body.String())
	}
	before, e := store.Catalog(ctx, false)
	if e != nil {
		t.Fatal(e)
	}
	if len(before.Sites) == 0 || len(before.Categories) == 0 {
		t.Fatalf("wrong password must not clear catalog: sites=%d cats=%d", len(before.Sites), len(before.Categories))
	}

	// Correct password -> 200 and all data cleared while admin session stays active
	ok := request(t, h, "POST", "/api/v1/admin/reset", map[string]string{"password": "test-password-long"}, cookie, who.CSRF, "")
	if ok.Code != 200 {
		t.Fatalf("expected 200 reset, got %d %s", ok.Code, ok.Body.String())
	}

	after, e := store.Catalog(ctx, false)
	if e != nil {
		t.Fatal(e)
	}
	if len(after.Sites) != 0 || len(after.Categories) != 0 {
		t.Fatalf("expected empty catalog after reset, got sites=%d cats=%d", len(after.Sites), len(after.Categories))
	}
	if after.Settings.Name != "拾页" || after.Settings.Description != "个人搜索工作台" || after.Settings.Footer != "收好每一份灵感" || after.Settings.Logo != "" {
		t.Fatalf("unexpected settings after reset: %+v", after.Settings)
	}
	if after.Settings.Widgets == nil || !after.Settings.Widgets.Weather.Enabled || after.Settings.Widgets.Weather.Slot != "left" || after.Settings.Widgets.Weather.Mode != "ip" {
		t.Fatalf("unexpected widgets after reset: %+v", after.Settings.Widgets)
	}

	var iconCount int
	if e := store.DB.QueryRowContext(ctx, "SELECT COUNT(*) FROM icon_assets").Scan(&iconCount); e != nil {
		t.Fatal(e)
	}
	if iconCount != 0 {
		t.Fatalf("expected 0 icon_assets after reset, got %d", iconCount)
	}

	// Verify admin session is still valid
	me := request(t, h, "GET", "/api/v1/auth/me", nil, cookie, "", "")
	if me.Code != 200 {
		t.Fatalf("expected admin session preserved after reset, got %d", me.Code)
	}
}

func multipartRestoreRequest(t *testing.T, h http.Handler, cookie *http.Cookie, csrf, password, filename string, payload []byte) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	if e := mw.WriteField("password", password); e != nil {
		t.Fatal(e)
	}
	if filename != "" {
		fw, e := mw.CreateFormFile("file", filename)
		if e != nil {
			t.Fatal(e)
		}
		if _, e := fw.Write(payload); e != nil {
			t.Fatal(e)
		}
	}
	if e := mw.Close(); e != nil {
		t.Fatal(e)
	}
	req := httptest.NewRequest("POST", "/api/v1/admin/restore", &buf)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	req.Header.Set("Origin", "http://example.com")
	if cookie != nil {
		req.AddCookie(cookie)
	}
	if csrf != "" {
		req.Header.Set("X-CSRF-Token", csrf)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestBackupRestoreAndSystemDockerVersion(t *testing.T) {
	t.Setenv("SHELF_DOCKER_VERSION", "edge · sha-1234567")

	store := testStore(t)
	if e := store.CreateAdmin("admin", "test-password-long"); e != nil {
		t.Fatal(e)
	}
	h := NewServer(store, Config{DataDir: filepath.Dir(store.Path)}).Handler()
	ctx := context.Background()

	// Customize data & add an icon asset before taking a real backup.
	if _, e := store.DB.ExecContext(ctx, "INSERT INTO icon_assets(id,content_type,content) VALUES(?,?,?)", "cafebabe", "image/png", []byte("pngbytes")); e != nil {
		t.Fatal(e)
	}
	if _, e := store.DB.ExecContext(ctx, "UPDATE settings SET name='星海工作台',description='备份前说明',footer='备份前页脚',logo='/api/v1/icons/cafebabe' WHERE id=1"); e != nil {
		t.Fatal(e)
	}
	origCatalog, e := store.Catalog(ctx, false)
	if e != nil {
		t.Fatal(e)
	}

	login := request(t, h, "POST", "/api/v1/auth/login", map[string]string{"username": "admin", "password": "test-password-long"}, nil, "", "")
	if login.Code != 200 {
		t.Fatalf("login failed: %d", login.Code)
	}
	cookie := login.Result().Cookies()[0]
	var who Identity
	if e := json.Unmarshal(login.Body.Bytes(), &who); e != nil {
		t.Fatal(e)
	}

	// Verify /api/v1/admin/system returns dockerVersion + inDocker
	sysRes := request(t, h, "GET", "/api/v1/admin/system", nil, cookie, "", "")
	if sysRes.Code != 200 {
		t.Fatalf("system info failed: %d %s", sysRes.Code, sysRes.Body.String())
	}
	var sysInfo struct {
		DockerVersion string `json:"dockerVersion"`
		InDocker      bool   `json:"inDocker"`
	}
	if e := json.Unmarshal(sysRes.Body.Bytes(), &sysInfo); e != nil {
		t.Fatal(e)
	}
	if !sysInfo.InDocker || !strings.Contains(sysInfo.DockerVersion, "edge · sha-1234567") {
		t.Fatalf("unexpected dockerVersion: %+v", sysInfo)
	}

	// Download a real backup via POST /api/v1/admin/backup
	backupRes := request(t, h, "POST", "/api/v1/admin/backup", nil, cookie, who.CSRF, "")
	if backupRes.Code != 200 {
		t.Fatalf("backup failed: %d %s", backupRes.Code, backupRes.Body.String())
	}
	backupBytes := backupRes.Body.Bytes()

	// Wipe all data via POST /api/v1/admin/reset
	resetRes := request(t, h, "POST", "/api/v1/admin/reset", map[string]string{"password": "test-password-long"}, cookie, who.CSRF, "")
	if resetRes.Code != 200 {
		t.Fatalf("reset failed: %d %s", resetRes.Code, resetRes.Body.String())
	}

	// Reject wrong password on restore -> 403
	badPw := multipartRestoreRequest(t, h, cookie, who.CSRF, "wrong-password-123", "shelf.db", backupBytes)
	if badPw.Code != 403 {
		t.Fatalf("expected 403 on wrong password restore, got %d %s", badPw.Code, badPw.Body.String())
	}

	// Reject non-SQLite file -> 400
	badFile := multipartRestoreRequest(t, h, cookie, who.CSRF, "test-password-long", "fake.db", []byte("not a sqlite file at all"))
	if badFile.Code != 400 {
		t.Fatalf("expected 400 on invalid file restore, got %d %s", badFile.Code, badFile.Body.String())
	}

	// Valid restore -> 200 and full fidelity restoration
	okRes := multipartRestoreRequest(t, h, cookie, who.CSRF, "test-password-long", "shelf-backup.db", backupBytes)
	if okRes.Code != 200 {
		t.Fatalf("expected 200 on valid restore, got %d %s", okRes.Code, okRes.Body.String())
	}
	var result RestoreResult
	if e := json.Unmarshal(okRes.Body.Bytes(), &result); e != nil {
		t.Fatal(e)
	}
	if result.Categories != len(origCatalog.Categories) || result.Sites != len(origCatalog.Sites) || result.Icons != 1 {
		t.Fatalf("unexpected restore counts: got %+v, want cats=%d sites=%d icons=1", result, len(origCatalog.Categories), len(origCatalog.Sites))
	}

	restored, e := store.Catalog(ctx, false)
	if e != nil {
		t.Fatal(e)
	}
	if restored.Settings.Name != "星海工作台" || restored.Settings.Logo != "/api/v1/icons/cafebabe" {
		t.Fatalf("settings not restored accurately: %+v", restored.Settings)
	}
	if len(restored.Sites) != len(origCatalog.Sites) || len(restored.Categories) != len(origCatalog.Categories) {
		t.Fatalf("catalog counts mismatch after restore")
	}

	// Session remains valid after hot restore
	me := request(t, h, "GET", "/api/v1/auth/me", nil, cookie, "", "")
	if me.Code != 200 {
		t.Fatalf("expected session preserved after restore, got %d", me.Code)
	}
}
