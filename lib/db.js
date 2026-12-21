import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { mkdirSync } from "node:fs";

let connection;
export function database() {
  if (connection) return connection;
  const dir = process.env.STITCHWORKS_ACCOUNT_DIR || process.cwd();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  connection = new DatabaseSync(path.join(dir, "account.sqlite3"));
  connection.exec(`
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS sales_documents (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, details TEXT);
    CREATE TABLE IF NOT EXISTS owner (id INTEGER PRIMARY KEY, username TEXT, password_hash TEXT);
    CREATE TABLE IF NOT EXISTS shop_profile (id INTEGER PRIMARY KEY, details TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS web_sessions (token TEXT PRIMARY KEY, csrf TEXT NOT NULL, authenticated INTEGER NOT NULL, expires INTEGER NOT NULL);
  `);
  return connection;
}
export function readProfile() {
  const row = database().prepare("SELECT details FROM shop_profile WHERE id=1").get();
  return row ? JSON.parse(row.details) : null;
}

export function readInvoices() {
  return database().prepare("SELECT revision,details FROM sales_documents WHERE details IS NOT NULL ORDER BY rowid")
    .all().map(row => ({...JSON.parse(row.details), revision:row.revision}));
}
