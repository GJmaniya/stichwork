import { database } from "../../lib/db";
import { postSession, revoke, issue } from "../../lib/session";
import { verifyPassword } from "../../lib/password";
export default async function handler(req,res) {
  const session = postSession(req,res,false);
  if (!session) return;
  const owner = database().prepare("SELECT username,password_hash FROM owner WHERE id=1").get();
  if (!owner || typeof req.body.password !== "string" || !(await verifyPassword(req.body.password, owner.password_hash)) || req.body.username?.trim() !== owner.username) {
    return res.redirect(303,"/login?error=1");
  }
  revoke(res,session);
  issue(res,true);
  res.redirect(303,"/");
}
