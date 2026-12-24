import {query} from "../../../lib/db";
import {openAdmin} from "../../../lib/admin";
import {verifyPassword} from "../../../lib/password";
export default async function handler(req,res) {
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="POST")return res.status(405).end();
 const origin=req.headers.origin;
 if(!origin || new URL(origin).host!==req.headers.host)return res.status(403).end();
 const row=(await query("SELECT username,password_hash FROM stitchworks.admin_account WHERE id=1")).rows[0];
 if(!row || req.body.username!==row.username || typeof req.body.password!=="string" || !(await verifyPassword(req.body.password,row.password_hash)))return res.redirect(303,"/admin?error=1");
 await openAdmin(res);res.redirect(303,"/admin");
}
