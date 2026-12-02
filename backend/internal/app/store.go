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

func (s *Store) ResetData(ctx context.Context) error {
	tx, e := s.DB.BeginTx(ctx, nil)
	if e != nil {
		return e
	}
	defer tx.Rollback()
	if _, e = tx.ExecContext(ctx, "DELETE FROM sites"); e != nil {
		return dbError(e)
	}
	if _, e = tx.ExecContext(ctx, "DELETE FROM categories WHERE parent_id IS NOT NULL"); e != nil {
		return dbError(e)
	}
	if _, e = tx.ExecContext(ctx, "DELETE FROM categories"); e != nil {
		return dbError(e)
	}
	if _, e = tx.ExecContext(ctx, "DELETE FROM icon_assets"); e != nil {
		return dbError(e)
	}
	if _, e = tx.ExecContext(ctx, "UPDATE settings SET name=?,description=?,footer=?,logo='',widgets='{}',version=version+1 WHERE id=1", "拾页", "个人搜索工作台", "收好每一份灵感"); e != nil {
		return dbError(e)
	}
	return tx.Commit()
}

type RestoreResult struct {
	Categories int `json:"categories"`
	Sites      int `json:"sites"`
	Icons      int `json:"icons"`
}

func tableColumns(ctx context.Context, db *sql.DB, table string) (map[string]bool, error) {
	rows, e := db.QueryContext(ctx, "PRAGMA table_info("+table+")")
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	cols := map[string]bool{}
	for rows.Next() {
		var cid int
		var name, ctype string
		var notnull, pk int
		var dflt sql.NullString
		if e = rows.Scan(&cid, &name, &ctype, &notnull, &dflt, &pk); e != nil {
			return nil, e
		}
		cols[name] = true
	}
	return cols, rows.Err()
}

func (s *Store) RestoreBackup(ctx context.Context, backupPath string) (RestoreResult, error) {
	var res RestoreResult
	src, e := sql.Open("sqlite", backupPath)
	if e != nil {
		return res, bad("无法打开备份文件", "file")
	}
	src.SetMaxOpenConns(1)
	defer src.Close()

	if _, e = src.ExecContext(ctx, "PRAGMA query_only=ON; PRAGMA busy_timeout=5000;"); e != nil {
		return res, bad("备份文件无法读取或已损坏", "file")
	}
	var integrity string
	if e = src.QueryRowContext(ctx, "PRAGMA integrity_check").Scan(&integrity); e != nil || integrity != "ok" {
		return res, bad("备份文件已损坏，未通过完整性校验", "file")
	}

	// Verify schema_migrations compatibility so future incompatible backups are rejected safely.
	migCols, e := tableColumns(ctx, src, "schema_migrations")
	if e != nil || !migCols["version"] {
		return res, bad("上传的文件不是有效的拾页数据库备份", "file")
	}
	entries, e := migrations.ReadDir("migrations")
	if e != nil {
		return res, e
	}
	known := map[string]bool{}
	for _, f := range entries {
		known[f.Name()] = true
	}
	mRows, e := src.QueryContext(ctx, "SELECT version FROM schema_migrations")
	if e != nil {
		return res, bad("无法读取备份结构版本", "file")
	}
	migCount := 0
	for mRows.Next() {
		var ver string
		if e = mRows.Scan(&ver); e != nil {
			mRows.Close()
			return res, bad("无法读取备份结构版本", "file")
		}
		migCount++
		if !known[ver] {
			mRows.Close()
			return res, bad("备份来自更高版本，请先升级应用后再恢复", "file")
		}
	}
	mRows.Close()
	if migCount == 0 {
		return res, bad("上传的文件不是有效的拾页数据库备份", "file")
	}

	catCols, e := tableColumns(ctx, src, "categories")
	if e != nil || !catCols["id"] || !catCols["name"] {
		return res, bad("备份缺少分类数据表，无法恢复", "file")
	}
	siteCols, e := tableColumns(ctx, src, "sites")
	if e != nil || !siteCols["id"] || !siteCols["url"] || !siteCols["category_id"] {
		return res, bad("备份缺少网站数据表，无法恢复", "file")
	}
	setCols, e := tableColumns(ctx, src, "settings")
	if e != nil || !setCols["name"] {
		return res, bad("备份缺少站点设置表，无法恢复", "file")
	}
	iconCols, _ := tableColumns(ctx, src, "icon_assets")

	// 1. Read categories
	catIconTypeExpr := "'builtin'"
	if catCols["icon_type"] {
		catIconTypeExpr = "COALESCE(icon_type,'builtin')"
	}
	catIconValExpr := "''"
	if catCols["icon_value"] {
		catIconValExpr = "COALESCE(icon_value,'')"
	}
	cRows, e := src.QueryContext(ctx, fmt.Sprintf("SELECT id,COALESCE(parent_id,''),name,COALESCE(icon,''),%s,%s,sort_order,enabled,version FROM categories ORDER BY sort_order,id", catIconTypeExpr, catIconValExpr))
	if e != nil {
		return res, bad("读取备份中的分类数据失败", "file")
	}
	var cats []Category
	for cRows.Next() {
		var c Category
		if e = cRows.Scan(&c.ID, &c.ParentID, &c.Name, &c.Icon, &c.IconType, &c.IconValue, &c.SortOrder, &c.Enabled, &c.Version); e != nil {
			cRows.Close()
			return res, bad("解析备份中的分类数据失败", "file")
		}
		if c.IconType == "" {
			c.IconType = "builtin"
		}
		cats = append(cats, c)
	}
	if e = cRows.Err(); e != nil {
		cRows.Close()
		return res, bad("读取备份中的分类数据失败", "file")
	}
	cRows.Close()

	// 2. Read sites
	siteIconTypeExpr := "CASE WHEN COALESCE(icon,'')<>'' THEN 'builtin' ELSE 'text' END"
	if siteCols["icon_type"] {
		siteIconTypeExpr = "COALESCE(icon_type,'text')"
	}
	siteIconValExpr := "''"
	if siteCols["icon_value"] {
		siteIconValExpr = "COALESCE(icon_value,'')"
	}
	sRows, e := src.QueryContext(ctx, fmt.Sprintf("SELECT id,category_id,name,description,url,color,COALESCE(symbol,''),COALESCE(icon,''),COALESCE(tag,''),sort_order,status,version,%s,%s FROM sites ORDER BY sort_order,id", siteIconTypeExpr, siteIconValExpr))
	if e != nil {
		return res, bad("读取备份中的网站数据失败", "file")
	}
	var sites []Site
	for sRows.Next() {
		var v Site
		if e = sRows.Scan(&v.ID, &v.CategoryID, &v.Name, &v.Description, &v.URL, &v.Color, &v.Symbol, &v.Icon, &v.Tag, &v.SortOrder, &v.Status, &v.Version, &v.IconType, &v.IconValue); e != nil {
			sRows.Close()
			return res, bad("解析备份中的网站数据失败", "file")
		}
		sites = append(sites, v)
	}
	if e = sRows.Err(); e != nil {
		sRows.Close()
		return res, bad("读取备份中的网站数据失败", "file")
	}
	sRows.Close()

	// 3. Read icon_assets (optional in legacy backups)
	type iconRow struct {
		id          string
		contentType string
		content     []byte
	}
	var icons []iconRow
	if iconCols["id"] && iconCols["content_type"] && iconCols["content"] {
		iRows, e := src.QueryContext(ctx, "SELECT id,content_type,content FROM icon_assets")
		if e != nil {
			return res, bad("读取备份中的图标资产失败", "file")
		}
		for iRows.Next() {
			var it iconRow
			if e = iRows.Scan(&it.id, &it.contentType, &it.content); e != nil {
				iRows.Close()
				return res, bad("解析备份中的图标资产失败", "file")
			}
			icons = append(icons, it)
		}
		if e = iRows.Err(); e != nil {
			iRows.Close()
			return res, bad("读取备份中的图标资产失败", "file")
		}
		iRows.Close()
	}

	// 4. Read settings row
	logoExpr := "''"
	if setCols["logo"] {
		logoExpr = "COALESCE(logo,'')"
	}
	widgetsExpr := "'{}'"
	if setCols["widgets"] {
		widgetsExpr = "COALESCE(widgets,'{}')"
	}
	var setName, setDesc, setFooter, setLogo, setWidgets string
	if e = src.QueryRowContext(ctx, fmt.Sprintf("SELECT name,description,footer,%s,%s FROM settings WHERE id=1", logoExpr, widgetsExpr)).Scan(&setName, &setDesc, &setFooter, &setLogo, &setWidgets); e != nil {
		return res, bad("备份缺少默认站点设置记录，无法恢复", "file")
	}
	decodedWidgets := decodeHeaderWidgets(setWidgets)
	encodedWidgets, e := json.Marshal(decodedWidgets)
	if e != nil {
		return res, e
	}

	// Close backup DB handle cleanly before applying transaction to live DB.
	_ = src.Close()

	tx, e := s.DB.BeginTx(ctx, nil)
	if e != nil {
		return res, e
	}
	defer tx.Rollback()

	if _, e = tx.ExecContext(ctx, "DELETE FROM sites"); e != nil {
		return res, dbError(e)
	}
	if _, e = tx.ExecContext(ctx, "DELETE FROM categories WHERE parent_id IS NOT NULL"); e != nil {
		return res, dbError(e)
	}
	if _, e = tx.ExecContext(ctx, "DELETE FROM categories"); e != nil {
		return res, dbError(e)
	}
	if _, e = tx.ExecContext(ctx, "DELETE FROM icon_assets"); e != nil {
		return res, dbError(e)
	}

	// Insert top-level categories first, then subcategories to satisfy self-FK.
	for _, passChild := range []bool{false, true} {
		for _, c := range cats {
			if (c.ParentID != "") != passChild {
				continue
			}
			if _, e = tx.ExecContext(ctx, "INSERT INTO categories(id,parent_id,name,icon,icon_type,icon_value,sort_order,enabled,version) VALUES(?,NULLIF(?,''),?,?,?,?,?,?,?)",
				c.ID, c.ParentID, c.Name, c.Icon, c.IconType, c.IconValue, c.SortOrder, c.Enabled, c.Version); e != nil {
				return res, bad("备份中的分类数据存在冲突或外键异常，已中止恢复", "file")
			}
		}
	}
	for _, v := range sites {
		if _, e = tx.ExecContext(ctx, "INSERT INTO sites(id,category_id,name,description,url,color,symbol,icon,tag,sort_order,status,version,icon_type,icon_value) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
			v.ID, v.CategoryID, v.Name, v.Description, v.URL, v.Color, v.Symbol, v.Icon, v.Tag, v.SortOrder, v.Status, v.Version, v.IconType, v.IconValue); e != nil {
			return res, bad("备份中的网站数据存在冲突或无效关联，已中止恢复", "file")
		}
	}
	for _, it := range icons {
		if _, e = tx.ExecContext(ctx, "INSERT INTO icon_assets(id,content_type,content) VALUES(?,?,?)", it.id, it.contentType, it.content); e != nil {
			return res, bad("备份中的图标资产写入失败，已中止恢复", "file")
		}
	}
	if _, e = tx.ExecContext(ctx, "UPDATE settings SET name=?,description=?,footer=?,logo=?,widgets=?,version=version+1 WHERE id=1",
		setName, setDesc, setFooter, setLogo, string(encodedWidgets)); e != nil {
		return res, dbError(e)
	}
	if e = tx.Commit(); e != nil {
		return res, e
	}
	return RestoreResult{Categories: len(cats), Sites: len(sites), Icons: len(icons)}, nil
}
