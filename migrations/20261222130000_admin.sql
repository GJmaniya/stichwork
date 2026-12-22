CREATE TABLE stitchworks.admin_account (id INTEGER PRIMARY KEY, username TEXT NOT NULL, password_hash TEXT NOT NULL);
CREATE TABLE stitchworks.admin_sessions (token TEXT PRIMARY KEY, csrf TEXT NOT NULL, expires BIGINT NOT NULL);
