import {randomBytes,createHash} from "node:crypto";
import {query} from "./db.js";
const digest = value => createHash("sha256").update(value).digest("hex");
export async function adminSession(req) {
  const token=req.cookies.stitchworks_admin;
  if (!token) return null;
  return (await query("SELECT * FROM stitchworks.admin_sessions WHERE token=$1 AND expires>$2",[digest(token),Date.now()])).rows[0];
}
export async function adminPost(req,res) {
  res.setHeader("Cache-Control","no-store");
  if(req.method!=="POST"){res.status(405).end();return null;}
  const session=await adminSession(req);
  if(!session || req.body.csrf!==session.csrf){res.status(403).end();return null;}
  return session;
}
export async function openAdmin(res) {
  const token=randomBytes(32).toString("hex"),csrf=randomBytes(32).toString("hex");
  await query("DELETE FROM stitchworks.admin_sessions WHERE expires<=$1",[Date.now()]);
  await query("INSERT INTO stitchworks.admin_sessions VALUES($1,$2,$3)",[digest(token),csrf,Date.now()+3600000]);
  res.setHeader("Set-Cookie","stitchworks_admin="+token+"; Path=/; HttpOnly; SameSite=Strict; Max-Age=3600"+(process.env.NODE_ENV==="production"?"; Secure":""));
}
