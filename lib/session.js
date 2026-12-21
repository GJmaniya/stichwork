import { randomBytes, createHash } from "node:crypto";
import { database } from "./db.js";

const cookie = "stitchworks_session";
const ttl = 8 * 60 * 60;
const key = value => createHash("sha256").update(value).digest("hex");
function setCookie(res, value, seconds) {
  res.setHeader("Set-Cookie", cookie + "=" + value + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" + seconds + (process.env.HTTPS_ONLY === "1" ? "; Secure" : ""));
}
export function current(req) {
  const raw = req.cookies[cookie];
  if (!raw) return null;
  return database().prepare("SELECT * FROM web_sessions WHERE token=? AND expires>?").get(key(raw), Date.now());
}
export function issue(res, authenticated) {
  const raw = randomBytes(32).toString("hex");
  const csrf = randomBytes(32).toString("hex");
  database().prepare("DELETE FROM web_sessions WHERE expires<=?").run(Date.now());
  database().prepare("INSERT INTO web_sessions VALUES(?,?,?,?)").run(key(raw), csrf, Number(authenticated), Date.now()+ttl*1000);
  setCookie(res, raw, ttl);
  return { csrf };
}
export function revoke(res, session) {
  database().prepare("DELETE FROM web_sessions WHERE token=?").run(session.token);
  setCookie(res, "", 0);
}
export function postSession(req, res, ownerOnly = true) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow","POST"); res.status(405).end(); return null; }
  const session = current(req);
  if (!session || (ownerOnly && !session.authenticated)) { res.redirect(303,"/login"); return null; }
  if (req.body?.csrf !== session.csrf) { res.status(403).send("Session verification failed. Reload and try again."); return null; }
  return session;
}
export const redirectTo = destination => ({ redirect: { destination, permanent: false } });
