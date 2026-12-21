import pg from "pg";
import { createDatabaseConnector } from "@aws-amplifygen3/db-js";
import { database } from "./sqlite.js";

const hosted = Boolean(process.env.AMPLIFY_DATABASE_HOST || process.env.AMPLIFY_BACKEND_URL || process.env.AMPLIFY_BACKEND_BRANCH_ARN);
const postgres = hosted || Boolean(process.env.STITCHWORKS_DATABASE_URL);
let poolPromise;
let sqliteQueue = Promise.resolve();

async function pool() {
  if (!poolPromise) {
    const config = hosted ? createDatabaseConnector().pgConfig() : { connectionString: process.env.STITCHWORKS_DATABASE_URL };
    poolPromise = Promise.resolve(config).then(options => new pg.Pool({ ...options, max: 4, maxLifetimeSeconds: 3000, allowExitOnIdle: true }))
      .catch(error => { poolPromise = undefined; throw error; });
  }
  return poolPromise;
}

function sqliteQuery(sql, params = []) {
  const statement = database().prepare(sql.replaceAll("stitchworks.", "main.").replace(/\$\d+/g, "?"));
  if (sql.startsWith("SELECT")) return { rows: statement.all(...params) };
  return { rowCount: statement.run(...params).changes };
}

function enqueue(task) {
  const result = sqliteQueue.then(task);
  sqliteQueue = result.catch(() => {});
  return result;
}

export async function query(sql, params = []) {
  if (postgres) return (await pool()).query(sql, params);
  return enqueue(() => sqliteQuery(sql, params));
}

export async function transaction(task) {
  if (!postgres) return enqueue(async () => {
    const db = database();
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = await task(sqliteQuery);
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  });
  const client = await (await pool()).connect();
  try {
    await client.query("BEGIN");
    const result = await task((sql, params) => client.query(sql, params));
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

export async function readProfile() {
  const { rows } = await query("SELECT details FROM stitchworks.shop_profile WHERE id=1");
  return rows.length ? JSON.parse(rows[0].details) : null;
}

export async function readInvoices() {
  const order = postgres ? "position" : "rowid";
  const { rows } = await query("SELECT revision,details FROM stitchworks.sales_documents WHERE details IS NOT NULL ORDER BY " + order);
  return rows.map(row => ({ ...JSON.parse(row.details), revision: row.revision }));
}

export async function lockDocuments(run) {
  if (postgres) await run("LOCK TABLE stitchworks.sales_documents IN SHARE ROW EXCLUSIVE MODE");
}

export function documentField(field) {
  return postgres ? `details::jsonb ->> '${field}'` : `json_extract(details, '$.${field}')`;
}
