package app

import (
	"context"
	"database/sql"
	"embed"
	_ "embed"
	"encoding/json"
	"fmt"
	_ "modernc.org/sqlite"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

//go:embed migrations/*.sql
var migrations embed.FS

//go:embed seed.json
var seed []byte

type Store struct {
	DB   *sql.DB
	Path string
}

func Open(dir string) (*Store, error) {
	if e := os.MkdirAll(dir, 0700); e != nil {
		return nil, e
	}
	path := filepath.Join(dir, "shelf.db")
	db, e := sql.Open("sqlite", path)
	if e != nil {
		return nil, e
	}
	db.SetMaxOpenConns(1)
	s := &Store{db, path}
	if _, e = db.Exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;"); e != nil {
		db.Close()
		return nil, e
	}
	if e = s.migrate(); e != nil {
		db.Close()
		return nil, e
	}
	return s, nil
}
func (s *Store) migrate() error {
	if _, e := s.DB.Exec("CREATE TABLE IF NOT EXISTS schema_migrations(version TEXT PRIMARY KEY,applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"); e != nil {
		return e
	}
	entries, e := migrations.ReadDir("migrations")
	if e != nil {
		return e
	}
	sort.Slice(entries, func(i, j int) bool { return entries[i].Name() < entries[j].Name() })
	rows, e := s.DB.Query("SELECT version FROM schema_migrations")
	if e != nil {
		return e
	}
	known := map[string]bool{}
	for _, f := range entries {
		known[f.Name()] = true
	}
	for rows.Next() {
		var v string
		if e = rows.Scan(&v); e != nil {
			rows.Close()
			return e
		}
		if !known[v] {
			rows.Close()
			return fmt.Errorf("database uses unknown migration %s; restore a compatible backup before downgrading", v)
		}
	}
	e = rows.Err()
	rows.Close()
	if e != nil {
		return e
	}
	seeded := false
	for _, f := range entries {
		var n int
		if e = s.DB.QueryRow("SELECT COUNT(*) FROM schema_migrations WHERE version=?", f.Name()).Scan(&n); e != nil {
			return e
		}
		if n > 0 {
			continue
		}
		body, e := migrations.ReadFile("migrations/" + f.Name())
		if e != nil {
			return e
		}
		tx, e := s.DB.Begin()
		if e != nil {
			return e
		}
		if _, e = tx.Exec(string(body)); e == nil && f.Name() == "001_initial.sql" {
			seeded = true
			var catalog Catalog
			e = json.Unmarshal(seed, &catalog)
			if e == nil {
				for _, c := range catalog.Categories {
					_, e = tx.Exec("INSERT INTO categories(id,parent_id,name,icon,sort_order,enabled) VALUES(?,NULLIF(?,''),?,?,?,?)", c.ID, c.ParentID, c.Name, c.Icon, c.SortOrder, c.Enabled)
					if e != nil {
						break
					}
				}
			}
			if e == nil {
				for _, v := range catalog.Sites {
					parsed, parseErr := url.Parse(v.URL)
					if parseErr != nil {
						e = parseErr
						break
					}
					parsed.Host = strings.ToLower(parsed.Host)
					if parsed.Path == "" {
						parsed.Path = "/"
					}
					v.URL = parsed.String()
					_, e = tx.Exec("INSERT INTO sites(id,category_id,name,description,url,color,symbol,icon,tag,sort_order,status) VALUES(?,?,?,?,?,?,?,?,?,?,?)", v.ID, v.CategoryID, v.Name, v.Description, v.URL, v.Color, v.Symbol, v.Icon, v.Tag, v.SortOrder, v.Status)
					if e != nil {
						break
					}
				}
			}
		} else if e == nil && f.Name() == "002_site_icons.sql" && seeded {
			_, e = tx.Exec("UPDATE sites SET icon_type='favicon'")
		}
		if e == nil {
			_, e = tx.Exec("INSERT INTO schema_migrations(version) VALUES(?)", f.Name())
		}
		if e != nil {
			tx.Rollback()
			return fmt.Errorf("migration %s: %w", f.Name(), e)
		}
		if e = tx.Commit(); e != nil {
			return e
		}
	}
	return nil
}
func (s *Store) Catalog(ctx context.Context, public bool) (Catalog, error) {
	out := Catalog{Categories: []Category{}, Sites: []Site{}}
	tx, e := s.DB.BeginTx(ctx, &sql.TxOptions{ReadOnly: true})
	if e != nil {
		return out, e
	}
	defer tx.Rollback()
	rows, e := tx.QueryContext(ctx, "SELECT id,COALESCE(parent_id,''),name,icon,icon_type,icon_value,sort_order,enabled,version FROM categories ORDER BY sort_order,id")
	if e != nil {
		return out, e
	}
	all := []Category{}
	for rows.Next() {
		var c Category
		if e = rows.Scan(&c.ID, &c.ParentID, &c.Name, &c.Icon, &c.IconType, &c.IconValue, &c.SortOrder, &c.Enabled, &c.Version); e != nil {
			rows.Close()
			return out, e
		}
		all = append(all, c)
	}
	e = rows.Err()
	rows.Close()
	if e != nil {
		return out, e
	}
	visible := map[string]bool{}
	for _, c := range all {
		if c.ParentID == "" && c.Enabled {
			visible[c.ID] = true
		}
	}
	for _, c := range all {
		if c.ParentID != "" && c.Enabled && visible[c.ParentID] {
			visible[c.ID] = true
		}
	}
	for _, c := range all {
		if !public || visible[c.ID] {
			out.Categories = append(out.Categories, c)
		}
	}
	rows, e = tx.QueryContext(ctx, "SELECT id,name,description,url,category_id,color,symbol,icon,tag,sort_order,status,version,icon_type,icon_value FROM sites ORDER BY sort_order,id")
	if e != nil {
		return out, e
	}
	for rows.Next() {
		var v Site
		if e = rows.Scan(&v.ID, &v.Name, &v.Description, &v.URL, &v.CategoryID, &v.Color, &v.Symbol, &v.Icon, &v.Tag, &v.SortOrder, &v.Status, &v.Version, &v.IconType, &v.IconValue); e != nil {
			rows.Close()
			return out, e
		}
		if !public || (v.Status == "published" && visible[v.CategoryID]) {
			out.Sites = append(out.Sites, v)
		}
	}
	e = rows.Err()
	rows.Close()
	if e != nil {
		return out, e
	}
	var rawWidgets string
	e = tx.QueryRowContext(ctx, "SELECT name,description,footer,logo,widgets,version FROM settings WHERE id=1").Scan(&out.Settings.Name, &out.Settings.Description, &out.Settings.Footer, &out.Settings.Logo, &rawWidgets, &out.Settings.Version)
	if e != nil {
		return out, e
	}
	widgets := decodeHeaderWidgets(rawWidgets)
	out.Settings.Widgets = &widgets
	return out, tx.Commit()
}
func (s *Store) Backup(ctx context.Context, dest string) error {
	abs, e := filepath.Abs(dest)
	if e != nil {
		return e
	}
	if _, e = os.Stat(abs); !os.IsNotExist(e) {
		return fmt.Errorf("backup destination already exists or cannot be inspected")
	}
	if e = os.MkdirAll(filepath.Dir(abs), 0700); e != nil {
		return e
	}
	_, e = s.DB.ExecContext(ctx, "VACUUM INTO '"+strings.ReplaceAll(abs, "'", "''")+"'")
	if e == nil {
		e = os.Chmod(abs, 0600)
	}
	return e
}
