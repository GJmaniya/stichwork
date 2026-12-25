import pg from "pg";
import { createDatabaseConnector } from "@aws-amplifygen3/db-js";
import { database } from "./sqlite.js";

// A separately deployed admin frontend may explicitly use the production database.
if (process.env.STITCHWORKS_SHARED_DATABASE_BRANCH_ARN) {
  if (!process.env.STITCHWORKS_SHARED_DATABASE_HOST) throw new Error("Shared database host is required.");
  process.env.AMPLIFY_BACKEND_BRANCH_ARN = process.env.STITCHWORKS_SHARED_DATABASE_BRANCH_ARN;
  process.env.AMPLIFY_DATABASE_HOST = process.env.STITCHWORKS_SHARED_DATABASE_HOST;
  process.env.AMPLIFY_DATABASE_PORT = "5432";
  process.env.AMPLIFY_DATABASE_NAME = "amplify";
}

const hosted = Boolean(process.env.AMPLIFY_DATABASE_HOST || process.env.AMPLIFY_BACKEND_URL || process.env.AMPLIFY_BACKEND_BRANCH_ARN);
const sharedDatabaseUrl = process.env.STITCHWORKS_DATABASE_URL;
const postgres = hosted || Boolean(sharedDatabaseUrl);
let poolPromise;
let sqliteQueue = Promise.resolve();

async function pool() {
  if (!poolPromise) {
    // An explicitly configured shared database must take precedence over branch-local Amplify databases.
    const config = sharedDatabaseUrl && !process.env.STITCHWORKS_SHARED_DATABASE_BRANCH_ARN ? { connectionString: sharedDatabaseUrl } : createDatabaseConnector().pgConfig();
    poolPromise = Promise.resolve(config).then(options => new pg.Pool({ ...options, max: 4, connectionTimeoutMillis: 90000, maxLifetimeSeconds: 3000, allowExitOnIdle: true }))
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

export async function readProfile(clientId) {
  const { rows } = await query("SELECT details FROM stitchworks.shop_profile WHERE id=$1", [clientId]);
  return rows.length ? JSON.parse(rows[0].details) : null;
}

export async function readInvoices(clientId) {
  const order = postgres ? "position" : "rowid";
  const { rows } = await query("SELECT revision,details FROM stitchworks.sales_documents WHERE client_id=$1 AND details IS NOT NULL ORDER BY " + order, [clientId]);
  return rows.map(row => ({ ...JSON.parse(row.details), revision: row.revision }));
}

export async function readAdminClients() {
  const order = postgres ? "position" : "rowid";
  const [owners, profiles, documents] = await Promise.all([
    query("SELECT id,username,created_at FROM stitchworks.owner WHERE password_hash<>'' ORDER BY id DESC"),
    query("SELECT id,details FROM stitchworks.shop_profile"),
    query("SELECT client_id,revision,details FROM stitchworks.sales_documents WHERE details IS NOT NULL ORDER BY client_id," + order),
  ]);
  const profileByClient = new Map(profiles.rows.map(row => [row.id, JSON.parse(row.details)]));
  const documentsByClient = new Map();
  for (const row of documents.rows) {
    const clientDocuments = documentsByClient.get(row.client_id) || [];
    clientDocuments.push({ ...JSON.parse(row.details), revision: row.revision });
    documentsByClient.set(row.client_id, clientDocuments);
  }
  return owners.rows.map(row => ({
    id: row.id,
    username: row.username,
    createdAt: row.created_at,
    profile: profileByClient.get(row.id) || null,
    documents: documentsByClient.get(row.id) || [],
  }));
}

export async function lockDocuments(run) {
  if (postgres) await run("LOCK TABLE stitchworks.sales_documents IN SHARE ROW EXCLUSIVE MODE");
}

export async function lockOwners(run) {
  if (postgres) await run("LOCK TABLE stitchworks.owner IN SHARE ROW EXCLUSIVE MODE");
}

export function documentField(field) {
  return postgres ? `details::jsonb ->> '${field}'` : `json_extract(details, '$.${field}')`;
}
