import { query } from "../../lib/db";
import { postSession, revoke, issue } from "../../lib/session";
import { verifyPassword } from "../../lib/password";
export default async function handler(req,res) {
  const session = await postSession(req,res,false);
  if (!session) return;
  const owner = (await query("SELECT username,password_hash FROM stitchworks.owner WHERE id=1")).rows[0];
  if (!owner || typeof req.body.password !== "string" || !(await verifyPassword(req.body.password, owner.password_hash)) || req.body.username?.trim() !== owner.username) {
    return res.redirect(303,"/login?error=1");
  }
  await revoke(res,session);
  await issue(res,true);
  res.redirect(303,"/");
}
