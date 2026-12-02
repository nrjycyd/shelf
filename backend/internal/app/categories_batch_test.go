package app

import (
	"context"
	"encoding/json"
	"path/filepath"
	"testing"
)

func TestBatchCategories(t *testing.T) {
	store := testStore(t)
	if e := store.CreateAdmin("admin", "test-password-long"); e != nil {
		t.Fatal(e)
	}
	h := NewServer(store, Config{DataDir: filepath.Dir(store.Path)}).Handler()
	ctx := context.Background()

	login := request(t, h, "POST", "/api/v1/auth/login", map[string]string{"username": "admin", "password": "test-password-long"}, nil, "", "")
	cookie := login.Result().Cookies()[0]
	var who Identity
	if e := json.Unmarshal(login.Body.Bytes(), &who); e != nil {
		t.Fatal(e)
	}

	// Create two empty top-level categories and two subcategories under parent1.
	p1, err := store.SaveCategory(ctx, Category{Name: "测试一级A", Icon: "Compass", Enabled: true}, true)
	if err != nil {
		t.Fatal(err)
	}
	p2, err := store.SaveCategory(ctx, Category{Name: "测试一级B", Icon: "Code2", Enabled: true}, true)
	if err != nil {
		t.Fatal(err)
	}
	c1, err := store.SaveCategory(ctx, Category{Name: "子分类1", ParentID: p1.ID, Icon: "Compass", Enabled: true}, true)
	if err != nil {
		t.Fatal(err)
	}
	c2, err := store.SaveCategory(ctx, Category{Name: "子分类2", ParentID: p1.ID, Icon: "Compass", Enabled: true}, true)
	if err != nil {
		t.Fatal(err)
	}

	// Batch hide subcategories.
	res := request(t, h, "POST", "/api/v1/admin/categories/batch", Batch{
		Action: "hide",
		Items: []Ref{
			{ID: c1.ID, Version: c1.Version},
			{ID: c2.ID, Version: c2.Version},
		},
	}, cookie, who.CSRF, "")
	if res.Code != 200 {
		t.Fatalf("batch hide: %d %s", res.Code, res.Body.String())
	}

	// Batch move c1 from p1 to p2.
	res = request(t, h, "POST", "/api/v1/admin/categories/batch", Batch{
		Action:   "move",
		ParentID: p2.ID,
		Items:    []Ref{{ID: c1.ID, Version: c1.Version + 1}},
	}, cookie, who.CSRF, "")
	if res.Code != 200 {
		t.Fatalf("batch move: %d %s", res.Code, res.Body.String())
	}

	// Add a site under c1 (now under p2) and verify deleting p2 is blocked with 409.
	if _, err := store.SaveSite(ctx, Site{
		Name: "测试站", Description: "简介", URL: "https://example.org", CategoryID: c1.ID,
		Color: "#3b5ccc", Symbol: "测", IconType: "text", Status: "published",
	}, true); err != nil {
		t.Fatal(err)
	}
	blocked := request(t, h, "POST", "/api/v1/admin/categories/batch", Batch{
		Action: "delete",
		Items:  []Ref{{ID: p2.ID, Version: p2.Version}},
	}, cookie, who.CSRF, "")
	if blocked.Code != 409 {
		t.Fatalf("expected 409 when parent has child with sites, got %d %s", blocked.Code, blocked.Body.String())
	}

	// Cascade delete empty p1 (should atomically delete p1 + its empty child c2).
	del := request(t, h, "POST", "/api/v1/admin/categories/batch", Batch{
		Action: "delete",
		Items:  []Ref{{ID: p1.ID, Version: p1.Version}},
	}, cookie, who.CSRF, "")
	if del.Code != 200 {
		t.Fatalf("cascade batch delete empty parent: %d %s", del.Code, del.Body.String())
	}

	cat, err := store.Catalog(ctx, false)
	if err != nil {
		t.Fatal(err)
	}
	for _, item := range cat.Categories {
		if item.ID == p1.ID || item.ID == c2.ID {
			t.Fatalf("expected %s to be deleted", item.ID)
		}
		if item.ID == c1.ID && (item.ParentID != p2.ID || item.Enabled) {
			t.Fatalf("unexpected c1 state after hide+move: %+v", item)
		}
	}
}
