package app

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/url"
	"regexp"
	"strings"
	"unicode/utf8"
)

var colorPattern = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)
var icons = map[string]bool{"": true, "Compass": true, "Sparkles": true, "Code2": true, "Palette": true, "BookOpen": true, "Globe": true, "Box": true, "Play": true, "Layers": true, "Zap": true, "Github": true, "Figma": true, "Aperture": true, "Bookmark": true, "FileText": true}

func textOK(s string, min, max int) bool { n := utf8.RuneCountInString(s); return n >= min && n <= max }
func dbError(e error) error {
	if e == nil {
		return nil
	}
	if strings.Contains(e.Error(), "UNIQUE constraint") {
		return conflict("名称或网址已存在，请检查已有记录")
	}
	if strings.Contains(e.Error(), "FOREIGN KEY constraint") {
		return conflict("记录仍有关联内容，请先迁移后再删除")
	}
	return e
}
func changed(result sql.Result, e error) error {
	if e != nil {
		return dbError(e)
	}
	n, e := result.RowsAffected()
	if e != nil {
		return e
	}
	if n == 0 {
		return conflict("记录已被修改或删除，请刷新后重试")
	}
	return nil
}
func categoryExists(tx *sql.Tx, id string) error {
	var n int
	if e := tx.QueryRow("SELECT COUNT(*) FROM categories WHERE id=?", id).Scan(&n); e != nil {
		return e
	}
	if n == 0 {
		return bad("请选择有效分类", "categoryId")
	}
	return nil
}
func (s *Store) SaveSite(ctx context.Context, v Site, create bool) (Site, error) {
	tx, e := s.DB.BeginTx(ctx, nil)
	if e != nil {
		return v, e
	}
	defer tx.Rollback()
	out, e := saveSite(tx, v, create)
	if e != nil {
		return out, e
	}
	return out, tx.Commit()
}
func saveSite(tx *sql.Tx, v Site, create bool) (Site, error) {
	v.Name = strings.TrimSpace(v.Name)
	v.Description = strings.TrimSpace(v.Description)
	v.URL = strings.TrimSpace(v.URL)
	if !textOK(v.Name, 1, 60) {
		return v, bad("网站名称需为 1–60 个字符", "name")
	}
	if !textOK(v.Description, 1, 200) {
		return v, bad("简介需为 1–200 个字符", "description")
	}
	u, e := url.Parse(v.URL)
	if e != nil || u.Hostname() == "" || u.User != nil || (u.Scheme != "https" && u.Scheme != "http") || len(v.URL) > 2048 {
		return v, bad("请输入有效的 http:// 或 https:// 网址", "url")
	}
	u.Host = strings.ToLower(u.Host)
	if u.Path == "" {
		u.Path = "/"
	}
	v.URL = u.String()
	if !colorPattern.MatchString(v.Color) {
		return v, bad("请选择有效颜色", "color")
	}
	if e = validateSiteIcon(tx, &v); e != nil {
		return v, e
	}
	if !icons[v.Icon] {
		return v, bad("请选择内置图标", "icon")
	}
	if !textOK(v.Symbol, 0, 2) {
		return v, bad("文字图标最多两个字符", "symbol")
	}
	if !textOK(v.Tag, 0, 12) {
		return v, bad("标签最多 12 个字符", "tag")
	}
	if v.Status != "draft" && v.Status != "published" {
		return v, bad("发布状态无效", "status")
	}
	if e = categoryExists(tx, v.CategoryID); e != nil {
		return v, e
	}
	if create {
		v.ID = randomToken(16)
		v.Version = 1
		if e = tx.QueryRow("SELECT COALESCE(MAX(sort_order),-1)+1 FROM sites WHERE category_id=?", v.CategoryID).Scan(&v.SortOrder); e != nil {
			return v, e
		}
		_, e = tx.Exec("INSERT INTO sites(id,name,description,url,category_id,color,symbol,icon,tag,sort_order,status,icon_type,icon_value) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)", v.ID, v.Name, v.Description, v.URL, v.CategoryID, v.Color, v.Symbol, v.Icon, v.Tag, v.SortOrder, v.Status, v.IconType, v.IconValue)
	} else {
		var result sql.Result
		result, e = tx.Exec("UPDATE sites SET name=?,description=?,url=?,category_id=?,color=?,symbol=?,icon=?,tag=?,status=?,icon_type=?,icon_value=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND version=?", v.Name, v.Description, v.URL, v.CategoryID, v.Color, v.Symbol, v.Icon, v.Tag, v.Status, v.IconType, v.IconValue, v.ID, v.Version)
		e = changed(result, e)
		v.Version++
	}
	if e != nil {
		return v, dbError(e)
	}
	return v, nil
}
func (s *Store) SaveCategory(ctx context.Context, c Category, create bool) (Category, error) {
	c.Name = strings.TrimSpace(c.Name)
	if !textOK(c.Name, 1, 30) || c.Name == "全部" || c.Name == "全部网站" || c.Name == "我的收藏" || c.Name == "其他" {
		return c, bad("名称需为 1–30 个字符，且不能使用系统保留名称", "name")
	}
	tx, e := s.DB.BeginTx(ctx, nil)
	if e != nil {
		return c, e
	}
	defer tx.Rollback()
	if e = validateCategoryIcon(tx, &c); e != nil {
		return c, e
	}
	if c.ParentID != "" {
		if c.ParentID == c.ID {
			return c, bad("分类不能作为自己的父分类", "parentId")
		}
		var p sql.NullString
		e = tx.QueryRow("SELECT parent_id FROM categories WHERE id=?", c.ParentID).Scan(&p)
		if errors.Is(e, sql.ErrNoRows) {
			return c, bad("父分类不存在", "parentId")
		}
		if e != nil {
			return c, e
		}
		if p.Valid {
			return c, bad("最多支持两级分类", "parentId")
		}
		var children int
		if e = tx.QueryRow("SELECT COUNT(*) FROM categories WHERE parent_id=?", c.ID).Scan(&children); e != nil {
			return c, e
		}
		if children > 0 {
			return c, bad("请先迁移子分类，再修改层级", "parentId")
		}
	}
	if create {
		c.ID = randomToken(16)
		c.Version = 1
		if e = tx.QueryRow("SELECT COALESCE(MAX(sort_order),-1)+1 FROM categories WHERE COALESCE(parent_id,'')=?", c.ParentID).Scan(&c.SortOrder); e != nil {
			return c, e
		}
		_, e = tx.Exec("INSERT INTO categories(id,parent_id,name,icon,icon_type,icon_value,sort_order,enabled) VALUES(?,NULLIF(?,''),?,?,?,?,?,?)", c.ID, c.ParentID, c.Name, c.Icon, c.IconType, c.IconValue, c.SortOrder, c.Enabled)
	} else {
		var result sql.Result
		result, e = tx.Exec("UPDATE categories SET parent_id=NULLIF(?,''),name=?,icon=?,icon_type=?,icon_value=?,enabled=?,version=version+1 WHERE id=? AND version=?", c.ParentID, c.Name, c.Icon, c.IconType, c.IconValue, c.Enabled, c.ID, c.Version)
		e = changed(result, e)
		c.Version++
	}
	if e != nil {
		return c, dbError(e)
	}
	return c, tx.Commit()
}

type Ref struct {
	ID      string `json:"id"`
	Version int    `json:"version"`
}
type Batch struct {
	Items      []Ref  `json:"items"`
	Action     string `json:"action"`
	CategoryID string `json:"categoryId"`
	ParentID   string `json:"parentId"`
}

func (s *Store) BatchSites(ctx context.Context, b Batch) error {
	if len(b.Items) < 1 || len(b.Items) > 500 {
		return bad("请选择 1–500 条记录", "items")
	}
	if b.Action != "delete" && b.Action != "published" && b.Action != "draft" && b.Action != "move" && b.Action != "reorder" {
		return bad("操作无效", "action")
	}
	tx, e := s.DB.BeginTx(ctx, nil)
	if e != nil {
		return e
	}
	defer tx.Rollback()
	if b.Action == "move" || b.Action == "reorder" {
		if e = categoryExists(tx, b.CategoryID); e != nil {
			return e
		}
	}
	if b.Action == "reorder" {
		var n int
		if e = tx.QueryRow("SELECT COUNT(*) FROM sites WHERE category_id=?", b.CategoryID).Scan(&n); e != nil {
			return e
		}
		if n != len(b.Items) {
			return conflict("分类内容已变化，请刷新后重新排序")
		}
	}
	seen := map[string]bool{}
	for i, v := range b.Items {
		if seen[v.ID] {
			return bad("重复记录", "items")
		}
		seen[v.ID] = true
		var result sql.Result
		switch b.Action {
		case "delete":
			result, e = tx.Exec("DELETE FROM sites WHERE id=? AND version=?", v.ID, v.Version)
		case "move":
			result, e = tx.Exec("UPDATE sites SET category_id=?,sort_order=(SELECT COALESCE(MAX(sort_order),-1)+1 FROM sites WHERE category_id=?),version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND version=?", b.CategoryID, b.CategoryID, v.ID, v.Version)
		case "reorder":
			result, e = tx.Exec("UPDATE sites SET sort_order=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND version=? AND category_id=?", i, v.ID, v.Version, b.CategoryID)
		default:
			result, e = tx.Exec("UPDATE sites SET status=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND version=?", b.Action, v.ID, v.Version)
		}
		if e = changed(result, e); e != nil {
			return e
		}
	}
	return tx.Commit()
}
func (s *Store) DeleteCategory(ctx context.Context, id string, version int) error {
	return changed(s.DB.ExecContext(ctx, "DELETE FROM categories WHERE id=? AND version=?", id, version))
}

func (s *Store) BatchCategories(ctx context.Context, b Batch) error {
	if len(b.Items) < 1 || len(b.Items) > 500 {
		return bad("请选择 1–500 条分类", "items")
	}
	if b.Action != "delete" && b.Action != "show" && b.Action != "hide" && b.Action != "move" {
		return bad("操作无效", "action")
	}
	tx, e := s.DB.BeginTx(ctx, nil)
	if e != nil {
		return e
	}
	defer tx.Rollback()

	seen := map[string]bool{}
	for _, v := range b.Items {
		if v.ID == "" {
			return bad("分类标识不能为空", "items")
		}
		if seen[v.ID] {
			return bad("重复的分类记录", "items")
		}
		seen[v.ID] = true
	}

	switch b.Action {
	case "show", "hide":
		enabled := 0
		if b.Action == "show" {
			enabled = 1
		}
		for _, v := range b.Items {
			result, err := tx.Exec("UPDATE categories SET enabled=?,version=version+1 WHERE id=? AND version=?", enabled, v.ID, v.Version)
			if err = changed(result, err); err != nil {
				return err
			}
		}
	case "move":
		if b.ParentID == "" {
			return bad("请选择目标一级分类", "parentId")
		}
		var targetParent sql.NullString
		e = tx.QueryRow("SELECT parent_id FROM categories WHERE id=?", b.ParentID).Scan(&targetParent)
		if errors.Is(e, sql.ErrNoRows) {
			return bad("目标一级分类不存在", "parentId")
		}
		if e != nil {
			return e
		}
		if targetParent.Valid {
			return bad("仅支持迁移到一级分类下", "parentId")
		}
		var nextOrder int
		if e = tx.QueryRow("SELECT COALESCE(MAX(sort_order),-1)+1 FROM categories WHERE parent_id=?", b.ParentID).Scan(&nextOrder); e != nil {
			return e
		}
		for _, v := range b.Items {
			if v.ID == b.ParentID {
				return bad("分类不能迁移到自己名下", "parentId")
			}
			var childCount int
			if e = tx.QueryRow("SELECT COUNT(*) FROM categories WHERE parent_id=?", v.ID).Scan(&childCount); e != nil {
				return e
			}
			if childCount > 0 {
				return bad("包含子分类的一级分类不能降级迁移", "items")
			}
			result, err := tx.Exec("UPDATE categories SET parent_id=?,sort_order=?,version=version+1 WHERE id=? AND version=?", b.ParentID, nextOrder, v.ID, v.Version)
			if err = changed(result, err); err != nil {
				return err
			}
			nextOrder++
		}
	case "delete":
		// Verify all explicitly selected items exist with matching versions.
		selectedIDs := make([]string, 0, len(b.Items))
		for _, v := range b.Items {
			var curVer int
			err := tx.QueryRow("SELECT version FROM categories WHERE id=?", v.ID).Scan(&curVer)
			if errors.Is(err, sql.ErrNoRows) || (err == nil && curVer != v.Version) {
				return conflict("部分分类已被修改或删除，请刷新后重试")
			}
			if err != nil {
				return err
			}
			selectedIDs = append(selectedIDs, v.ID)
		}

		// Cascade collect all child categories belonging to any selected parent.
		allIDs := map[string]bool{}
		for _, id := range selectedIDs {
			allIDs[id] = true
		}
		for _, id := range selectedIDs {
			rows, err := tx.Query("SELECT id FROM categories WHERE parent_id=?", id)
			if err != nil {
				return err
			}
			for rows.Next() {
				var childID string
				if err = rows.Scan(&childID); err != nil {
					rows.Close()
					return err
				}
				allIDs[childID] = true
			}
			if err = rows.Err(); err != nil {
				rows.Close()
				return err
			}
			rows.Close()
		}

		// Reject if any category in the deletion set still has sites attached.
		for id := range allIDs {
			var siteCount int
			if err := tx.QueryRow("SELECT COUNT(*) FROM sites WHERE category_id=?", id).Scan(&siteCount); err != nil {
				return err
			}
			if siteCount > 0 {
				return conflict("所选分类（含下属子分类）下仍有网站，请先迁移或删除网站后再删除")
			}
		}

		// Delete subcategories first, then top-level categories to respect FK constraints.
		for id := range allIDs {
			if _, err := tx.Exec("DELETE FROM categories WHERE id=? AND parent_id IS NOT NULL", id); err != nil {
				return dbError(err)
			}
		}
		for id := range allIDs {
			if _, err := tx.Exec("DELETE FROM categories WHERE id=?", id); err != nil {
				return dbError(err)
			}
		}
	}

	return tx.Commit()
}

type CategoryOrder struct {
	Groups []Batch `json:"groups"`
}

func (s *Store) ReorderCategories(ctx context.Context, order CategoryOrder) error {
	tx, e := s.DB.BeginTx(ctx, nil)
	if e != nil {
		return e
	}
	defer tx.Rollback()
	var total int
	if e = tx.QueryRow("SELECT COUNT(*) FROM categories").Scan(&total); e != nil {
		return e
	}
	seen := map[string]bool{}
	parents := map[string]bool{}
	for _, b := range order.Groups {
		if parents[b.ParentID] {
			return bad("重复的分类分组", "groups")
		}
		parents[b.ParentID] = true
		var n int
		if e = tx.QueryRow("SELECT COUNT(*) FROM categories WHERE COALESCE(parent_id,'')=?", b.ParentID).Scan(&n); e != nil {
			return e
		}
		if n != len(b.Items) || n == 0 {
			return conflict("分类已变化，请刷新后重新排序")
		}
		for i, v := range b.Items {
			if seen[v.ID] {
				return bad("重复分类", "items")
			}
			seen[v.ID] = true
			if e = changed(tx.Exec("UPDATE categories SET sort_order=?,version=version+1 WHERE id=? AND version=? AND COALESCE(parent_id,'')=?", i, v.ID, v.Version, b.ParentID)); e != nil {
				return e
			}
		}
	}
	if len(seen) != total || total == 0 {
		return conflict("分类已变化，请刷新后重新排序")
	}
	return tx.Commit()
}
func (s *Store) SaveSettings(ctx context.Context, v Settings) error {
	v.Name = strings.TrimSpace(v.Name)
	v.Description = strings.TrimSpace(v.Description)
	v.Footer = strings.TrimSpace(v.Footer)
	v.Logo = strings.TrimSpace(v.Logo)
	if !textOK(v.Name, 1, 30) {
		return bad("站点名称需为 1–30 个字符", "name")
	}
	if !textOK(v.Description, 0, 100) {
		return bad("说明最多 100 个字符", "description")
	}
	if !textOK(v.Footer, 0, 100) {
		return bad("页脚最多 100 个字符", "footer")
	}
	if v.Logo != "" {
		if match := assetPattern.FindStringSubmatch(v.Logo); match != nil {
			var count int
			if e := s.DB.QueryRowContext(ctx, "SELECT COUNT(*) FROM icon_assets WHERE id=?", match[1]).Scan(&count); e != nil {
				return e
			}
			if count == 0 {
				return bad("上传的 Logo 不存在，请重新上传", "logo")
			}
		} else {
			u, e := url.Parse(v.Logo)
			if e != nil || u.Hostname() == "" || u.User != nil || (u.Scheme != "http" && u.Scheme != "https") || len(v.Logo) > 2048 {
				return bad("请输入有效的 http(s) 图片链接，或上传本地图片", "logo")
			}
		}
	}
	if v.Widgets == nil {
		return changed(s.DB.ExecContext(ctx, "UPDATE settings SET name=?,description=?,footer=?,logo=?,version=version+1 WHERE id=1 AND version=?", v.Name, v.Description, v.Footer, v.Logo, v.Version))
	}
	normalized, e := normalizeHeaderWidgets(*v.Widgets)
	if e != nil {
		return e
	}
	encoded, e := json.Marshal(normalized)
	if e != nil {
		return e
	}
	return changed(s.DB.ExecContext(ctx, "UPDATE settings SET name=?,description=?,footer=?,logo=?,widgets=?,version=version+1 WHERE id=1 AND version=?", v.Name, v.Description, v.Footer, v.Logo, string(encoded), v.Version))
}

var legacyID = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

func (s *Store) ImportSites(ctx context.Context, sites []Site) error {
	if len(sites) < 1 || len(sites) > 200 {
		return bad("每次可导入 1–200 个网站", "sites")
	}
	tx, e := s.DB.BeginTx(ctx, nil)
	if e != nil {
		return e
	}
	defer tx.Rollback()
	for _, v := range sites {
		oldID := v.ID
		out, e := saveSite(tx, v, true)
		if e != nil {
			return e
		}
		if legacyID.MatchString(oldID) {
			if _, e = tx.Exec("UPDATE sites SET id=? WHERE id=?", oldID, out.ID); e != nil {
				return dbError(e)
			}
		}
	}
	return tx.Commit()
}
