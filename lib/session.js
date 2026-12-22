import { randomBytes, createHash } from "node:crypto";
import { query } from "./db.js";

const cookie = "stitchworks_session";
const ttl = 8 * 60 * 60;
const key = value => createHash("sha256").update(value).digest("hex");
function setCookie(res, value, seconds) {
  res.setHeader("Set-Cookie", cookie + "=" + value + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" + seconds + (process.env.HTTPS_ONLY === "1" ? "; Secure" : ""));
}
export async function current(req) {
  const raw = req.cookies[cookie];
  if (!raw) return null;
  return (await query("SELECT * FROM stitchworks.web_sessions WHERE token=$1 AND expires>$2 AND (authenticated=0 OR EXISTS (SELECT 1 FROM stitchworks.owner o WHERE o.id=web_sessions.client_id AND o.password_hash<>''))", [key(raw), Date.now()])).rows[0];
}
export async function issue(res, authenticated, clientId = 1) {
  const raw = randomBytes(32).toString("hex");
  const csrf = randomBytes(32).toString("hex");
  await query("DELETE FROM stitchworks.web_sessions WHERE expires<=$1", [Date.now()]);
  await query("INSERT INTO stitchworks.web_sessions (token,csrf,authenticated,expires,client_id) VALUES($1,$2,$3,$4,$5)", [key(raw), csrf, Number(authenticated), Date.now()+ttl*1000,clientId]);
  setCookie(res, raw, ttl);
  return { csrf };
}
export async function revoke(res, session) {
  await query("DELETE FROM stitchworks.web_sessions WHERE token=$1", [session.token]);
  setCookie(res, "", 0);
}
export async function postSession(req, res, ownerOnly = true) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow","POST"); res.status(405).end(); return null; }
  const session = await current(req);
  if (!session || (ownerOnly && !session.authenticated)) { res.redirect(303,"/login"); return null; }
  if (req.body?.csrf !== session.csrf) { res.status(403).send("Session verification failed. Reload and try again."); return null; }
  return session;
}
export const redirectTo = destination => ({ redirect: { destination, permanent: false } });
