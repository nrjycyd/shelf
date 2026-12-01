package app

import (
	"context"
	"encoding/json"
	"path/filepath"
	"strings"
	"testing"
)

func TestAdminPluginsSettings(t *testing.T) {
	store := testStore(t)
	if e := store.CreateAdmin("admin", "test-password-long"); e != nil {
		t.Fatal(e)
	}
	h := NewServer(store, Config{DataDir: filepath.Dir(store.Path)}).Handler()
	ctx := context.Background()

	cat, err := store.Catalog(ctx, true)
	if err != nil {
		t.Fatalf("catalog: %v", err)
	}
	if cat.Settings.Widgets == nil {
		t.Fatalf("expected default widgets to be populated")
	}
	if !cat.Settings.Widgets.Weather.Enabled || cat.Settings.Widgets.Weather.Slot != "left" || cat.Settings.Widgets.Weather.Mode != "ip" {
		t.Fatalf("unexpected default weather config: %+v", cat.Settings.Widgets.Weather)
	}

	// Verify CSP allows the weather/geolocation endpoints while keeping script-src strict.
	pub := request(t, h, "GET", "/api/v1/catalog", nil, nil, "", "")
	if pub.Code != 200 {
		t.Fatalf("public catalog: %d", pub.Code)
	}
	csp := pub.Header().Get("Content-Security-Policy")
	if !strings.Contains(csp, "script-src 'self'") || !strings.Contains(csp, "https://api.open-meteo.com") || !strings.Contains(csp, "https://api.myip.la") {
		t.Fatalf("unexpected CSP header: %s", csp)
	}

	login := request(t, h, "POST", "/api/v1/auth/login", map[string]string{"username": "admin", "password": "test-password-long"}, nil, "", "")
	cookie := login.Result().Cookies()[0]
	var who Identity
	if e := json.Unmarshal(login.Body.Bytes(), &who); e != nil {
		t.Fatal(e)
	}

	// Reject city mode without city when enabled.
	res := request(t, h, "PUT", "/api/v1/admin/plugins", PluginsPayload{
		Widgets: HeaderWidgets{
			Weather: WeatherWidgetConfig{Enabled: true, Slot: "center", Mode: "city", City: "   "},
		},
		Version: cat.Settings.Version,
	}, cookie, who.CSRF, "")
	if res.Code != 400 {
		t.Fatalf("expected 400 when city mode has empty city, got %d", res.Code)
	}

	// Reject invalid slot.
	res = request(t, h, "PUT", "/api/v1/admin/plugins", PluginsPayload{
		Widgets: HeaderWidgets{
			Weather: WeatherWidgetConfig{Enabled: true, Slot: "bottom", Mode: "ip"},
		},
		Version: cat.Settings.Version,
	}, cookie, who.CSRF, "")
	if res.Code != 400 {
		t.Fatalf("expected 400 for invalid slot, got %d", res.Code)
	}

	// Save valid custom city widget in center slot via dedicated plugins endpoint.
	res = request(t, h, "PUT", "/api/v1/admin/plugins", PluginsPayload{
		Widgets: HeaderWidgets{
			Weather: WeatherWidgetConfig{Enabled: true, Slot: "center", Mode: "city", City: " 杭州 "},
		},
		Version: cat.Settings.Version,
	}, cookie, who.CSRF, "")
	if res.Code != 200 {
		t.Fatalf("save valid plugins: %d %s", res.Code, res.Body.String())
	}

	// Stale version fails with 409 conflict.
	stale := request(t, h, "PUT", "/api/v1/admin/plugins", PluginsPayload{
		Widgets: HeaderWidgets{
			Weather: WeatherWidgetConfig{Enabled: false, Slot: "right", Mode: "ip"},
		},
		Version: cat.Settings.Version,
	}, cookie, who.CSRF, "")
	if stale.Code != 409 {
		t.Fatalf("expected 409 conflict for stale version, got %d", stale.Code)
	}

	cat2, err := store.Catalog(ctx, true)
	if err != nil {
		t.Fatalf("catalog after save: %v", err)
	}
	w := cat2.Settings.Widgets.Weather
	if !w.Enabled || w.Slot != "center" || w.Mode != "city" || w.City != "杭州" {
		t.Fatalf("unexpected persisted weather config: %+v", w)
	}

	// Saving Site Settings without widgets preserves plugin settings.
	siteUpdate := cat2.Settings
	siteUpdate.Widgets = nil
	siteUpdate.Footer = "新的页脚"
	res = request(t, h, "PUT", "/api/v1/admin/settings", siteUpdate, cookie, who.CSRF, "")
	if res.Code != 200 {
		t.Fatalf("save settings without widgets: %d %s", res.Code, res.Body.String())
	}
	cat3, err := store.Catalog(ctx, true)
	if err != nil {
		t.Fatalf("catalog after site settings save: %v", err)
	}
	if cat3.Settings.Widgets.Weather.City != "杭州" || cat3.Settings.Widgets.Weather.Slot != "center" {
		t.Fatalf("expected widgets to be preserved, got: %+v", cat3.Settings.Widgets.Weather)
	}
}
