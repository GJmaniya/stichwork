import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { mkdirSync } from "node:fs";

let connection;
export function database() {
  if (process.env.AWS_EXECUTION_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.AWS_APP_ID) {
    throw new Error("Enable the Amplify database backend before using Stitchworks on AWS.");
  }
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
  connection.exec("BEGIN IMMEDIATE");
  try {
    if (!connection.prepare("PRAGMA table_info(sales_documents)").all().some(column => column.name === "client_id")) {
      connection.exec(`
        ALTER TABLE sales_documents RENAME TO documents_before_clients;
        CREATE TABLE sales_documents (id TEXT NOT NULL, revision INTEGER NOT NULL, details TEXT, client_id INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(client_id,id));
        INSERT INTO sales_documents(id,revision,details) SELECT id,revision,details FROM documents_before_clients ORDER BY rowid;
        DROP TABLE documents_before_clients;
        ALTER TABLE web_sessions ADD COLUMN client_id INTEGER NOT NULL DEFAULT 1;
        CREATE UNIQUE INDEX client_username ON owner(username);
      `);
    }
    connection.exec(`
      CREATE TABLE IF NOT EXISTS admin_account (id INTEGER PRIMARY KEY, username TEXT NOT NULL, password_hash TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS admin_sessions (token TEXT PRIMARY KEY, csrf TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS admin_sessions_expiry ON admin_sessions(expires);
    `);
    if (!connection.prepare("PRAGMA table_info(owner)").all().some(column => column.name === "created_at")) {
      connection.exec("ALTER TABLE owner ADD COLUMN created_at INTEGER");
    }
    connection.exec("COMMIT");
  } catch (error) {
    connection.exec("ROLLBACK");
    connection.close();
    connection = undefined;
    throw error;
  }
  return connection;
}
