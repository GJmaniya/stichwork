// Run locally against an empty, migrated PostgreSQL database.
import { DatabaseSync } from "node:sqlite";
import { transaction } from "../lib/db.js";

const file = process.argv[2];
if (!file || !process.env.STITCHWORKS_DATABASE_URL) {
  throw new Error("Supply the SQLite file path and a server-only STITCHWORKS_DATABASE_URL.");
}
const source = new DatabaseSync(file, {readOnly:true});
try {
  source.exec("BEGIN");
  await transaction(async run => {
    await run("LOCK TABLE stitchworks.owner, stitchworks.shop_profile, stitchworks.sales_documents IN EXCLUSIVE MODE");
    for (const table of ["owner","shop_profile","sales_documents"]) {
      if ((await run("SELECT 1 FROM stitchworks." + table + " LIMIT 1")).rows.length) {
        throw new Error("Import requires an empty destination shop.");
      }
    }
    for (const [table, columns] of [
      ["owner", ["id","username","password_hash"]],
      ["shop_profile", ["id","details"]],
      ["sales_documents", source.prepare("PRAGMA table_info(sales_documents)").all().some(col => col.name === "client_id") ? ["id","revision","details","client_id"] : ["id","revision","details"]]
    ]) {
      const names = columns.join(",");
      const placeholders = columns.map((_, index) => "$" + (index+1)).join(",");
      for (const row of source.prepare("SELECT " + names + " FROM " + table + " ORDER BY rowid").iterate()) {
        await run("INSERT INTO stitchworks." + table + " (" + names + ") VALUES (" + placeholders + ")", columns.map(name => row[name]));
      }
    }
  });
  console.log("Shop imported. Sign in again on each device.");
} finally { source.close(); }
