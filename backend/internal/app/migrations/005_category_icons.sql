ALTER TABLE categories ADD COLUMN icon_type TEXT NOT NULL DEFAULT 'builtin';
ALTER TABLE categories ADD COLUMN icon_value TEXT NOT NULL DEFAULT '';
