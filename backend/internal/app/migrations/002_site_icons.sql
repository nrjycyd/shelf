ALTER TABLE sites ADD COLUMN icon_type TEXT NOT NULL DEFAULT 'text';
ALTER TABLE sites ADD COLUMN icon_value TEXT NOT NULL DEFAULT '';
UPDATE sites SET icon_type=CASE WHEN icon<>'' THEN 'builtin' ELSE 'text' END;
CREATE TABLE icon_assets (
 id TEXT PRIMARY KEY,
 content_type TEXT NOT NULL,
 content BLOB NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
