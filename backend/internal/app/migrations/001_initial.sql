CREATE TABLE categories (
 id TEXT PRIMARY KEY, parent_id TEXT REFERENCES categories(id) ON DELETE RESTRICT,
 name TEXT NOT NULL, icon TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0,
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)), version INTEGER NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX category_sibling_name ON categories(COALESCE(parent_id,''),name);
CREATE TABLE sites (
 id TEXT PRIMARY KEY, category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
 name TEXT NOT NULL, description TEXT NOT NULL, url TEXT NOT NULL UNIQUE,
 color TEXT NOT NULL, symbol TEXT NOT NULL DEFAULT '', icon TEXT NOT NULL DEFAULT '', tag TEXT NOT NULL DEFAULT '',
 sort_order INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL CHECK(status IN ('draft','published')),
 version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX site_category_order ON sites(category_id,sort_order);
CREATE TABLE users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL);
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, csrf TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX session_expiry ON sessions(expires_at);
CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK(id=1),name TEXT NOT NULL,description TEXT NOT NULL,footer TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1);
INSERT INTO settings(id,name,description,footer) VALUES(1,'拾页','个人搜索工作台','收好每一份灵感');
