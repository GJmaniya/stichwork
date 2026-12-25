import { readAdminClients, transaction, lockOwners } from "../lib/db.js";
import { randomUUID } from "node:crypto";
import { hashPassword } from "../lib/password.js";

const escape = value => String(value ?? "").replace(/[&<>"']/g, char =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
function details(value) {
  if (value === null || typeof value !== "object") return escape(value);
  if (Array.isArray(value)) return "<ol>" + value.map(item => "<li>" + details(item) + "</li>").join("") + "</ol>";
  return "<dl class='fields'>" + Object.entries(value).filter(([,v]) => v !== null && v !== "").map(([k,v]) =>
    `<div><dt>${escape(k.replace(/([a-z])([A-Z])/g,"$1 $2"))}</dt><dd>${details(v)}</dd></div>`).join("") + "</dl>";
}
export async function createClient(fields) {
  const username = (fields.get("username") || "").trim();
  const password = fields.get("password") || "";
  if (!username || username.length > 100 || !password || password.length > 256) return "Enter a username and password within the indicated limits.";
  const hash = await hashPassword(password);
  return transaction(async run => {
    await lockOwners(run);
    // Release a deleted login name while leaving its historical client ID intact.
    await run("UPDATE stitchworks.owner SET username=$1 WHERE username=$2 AND password_hash=''", [
      "archived-" + randomUUID(), username
    ]);
    const result = await run("INSERT INTO stitchworks.owner(id,username,password_hash,created_at) SELECT COALESCE(MAX(id),1)+1,$1,$2,$3 FROM stitchworks.owner WHERE 1=1 ON CONFLICT(username) DO NOTHING", [username,hash,Date.now()]);
    return result.rowCount ? "" : "That username is already in use.";
  });
}
export async function deleteClient(fields) {
  const id = Number(fields.get("clientId"));
  const username = fields.get("confirmation") || "";
  if (!Number.isSafeInteger(id) || id < 1 || !username) return "Type the client's username to confirm deletion.";
  return transaction(async run => {
    await lockOwners(run);
    // Keep the identity reserved so existing billing records can never be inherited by a new user.
    const result = await run("UPDATE stitchworks.owner SET password_hash='' WHERE id=$1 AND username=$2 AND password_hash<>''", [id, username]);
    if (!result.rowCount) return "Check the username. The account may already be deleted.";
    await run("DELETE FROM stitchworks.web_sessions WHERE client_id=$1 AND authenticated=1", [id]);
    return "";
  });
}
export function clientDay(createdAt, now = Date.now()) {
  if (createdAt == null) return "Creation date unavailable";
  const day = value => {
    const parts = new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(Number(value)));
    const values = Object.fromEntries(parts.map(part => [part.type,part.value]));
    return Date.UTC(Number(values.year),Number(values.month)-1,Number(values.day));
  };
  return "Day " + Math.max(1,Math.floor((day(now)-day(createdAt))/86400000)+1);
}
export function groupedBills(records, challan = false) {
  const groups = new Map();
  const currency = new Intl.NumberFormat("en-IN", {style:"currency",currency:"INR"});
  for (const doc of records.filter(record => challan ? record.documentType === "challan" : record.documentType !== "challan")) {
    const name = ((challan ? doc.deliveryName || doc.customer : doc.customer || doc.deliveryName) || "Unnamed party").trim();
    const key = name.replace(/\s+/g," ").toLowerCase();
    if (!groups.has(key)) groups.set(key,{name,items:[]});
    groups.get(key).items.push(...(doc.items || []).map(item => ({...item,billDate:(challan ? doc.challanDate : doc.billDate) || doc.issueDate || ""})));
  }
  return [...groups.values()].map(group => `<details class="record party-record"><summary><span>${escape(group.name)}</span><span class="party-chevron" aria-hidden="true">⌄</span></summary>
    <div class="party-table-wrap"><table class="admin-party-products"><thead><tr><th scope="col">Date</th><th scope="col">Product</th><th scope="col">Price</th></tr></thead><tbody>
    ${group.items.map(item => `<tr><td>${escape(item.billDate || "—")}</td><td>${escape(item.description || "—")}</td><td>${escape(Number.isFinite(Number(item.rate)) ? currency.format(Number(item.rate)) : "—")}</td></tr>`).join("")}
    </tbody></table></div></details>`).join("");
}
export async function dashboard(message = "") {
  const clients = await readAdminClients();
  const docs = clients.flatMap(client => client.documents);
  const challanTotal = docs.filter(doc => doc.documentType === "challan").length;
  const metrics = [["Active clients", clients.length], ["Sales bills", docs.length-challanTotal], ["Delivery challans", challanTotal]];
  return `<dl class="metrics">${metrics.map(([name,value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join("")}</dl>${message ? '<p role="status">'+escape(message)+'</p>' : ""}<div class="layout"><section class="panel directory"><h2>Client directory</h2>${clients.map(client => {
    const records = client.documents;
    const challans = records.filter(doc => doc.documentType === "challan").length;
    return `<details class="client"><summary><span class="avatar" aria-hidden="true">${escape(Array.from(client.profile?.businessName || client.username)[0] || "•")}</span><span class="identity"><strong>${escape(client.profile?.businessName || client.username)}</strong>${client.profile?.businessName ? `<small>${escape(client.username)}</small>` : ""}</span><span class="client-day">${clientDay(client.createdAt)}</span><span class="counts">${records.length-challans} bills · ${challans} challans</span></summary>
    <div class="expanded"><h3>Shop profile</h3>${client.profile ? details(client.profile) : "<p>Profile pending</p>"}<section class="admin-document-group"><h3>Bills by party</h3>${groupedBills(records) || '<p class="document-group-empty">No bills yet.</p>'}</section>
    <section class="admin-document-group"><h3>Challans by party</h3>${groupedBills(records, true) || '<p class="document-group-empty">No challans yet.</p>'}</section>
    <details class="danger"><summary>Delete user</summary><form method="post" action="/admin/users/delete">
    <p>This removes access and signs the user out. Billing records are retained.</p>
    <input type="hidden" name="clientId" value="${client.id}"><label>Type ${escape(client.username)} to confirm<input name="confirmation" required autocomplete="off"></label>
    <button>Confirm deletion</button></form></details></div></details>`;
  }).join("") || "<p>No client accounts yet.</p>"}</section>
  <section class="panel"><h2>Create user</h2>
  <form method="post" action="/admin/users"><label for="username">Username</label><input id="username" name="username" maxlength="100" required autocomplete="off">
  <label for="new-password">Password</label><input id="new-password" type="password" name="password" maxlength="256" required autocomplete="new-password"><button>Create user</button></form></section></div>`;
}
