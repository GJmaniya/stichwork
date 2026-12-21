CREATE SCHEMA stitchworks;
REVOKE ALL ON SCHEMA stitchworks FROM PUBLIC;
CREATE TABLE stitchworks.owner (id INTEGER PRIMARY KEY CHECK (id=1), username TEXT NOT NULL, password_hash TEXT NOT NULL);
CREATE TABLE stitchworks.shop_profile (id INTEGER PRIMARY KEY CHECK (id=1), details TEXT NOT NULL);
CREATE TABLE stitchworks.web_sessions (token TEXT PRIMARY KEY, csrf TEXT NOT NULL, authenticated INTEGER NOT NULL, expires BIGINT NOT NULL);
CREATE INDEX web_sessions_expiry ON stitchworks.web_sessions(expires);
CREATE TABLE stitchworks.sales_documents (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, details TEXT, position BIGINT GENERATED ALWAYS AS IDENTITY);
