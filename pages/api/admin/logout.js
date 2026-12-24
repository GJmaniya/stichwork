import {adminPost} from "../../../lib/admin";
import {query} from "../../../lib/db";
export default async function handler(req,res) {
 const session=await adminPost(req,res);if(!session)return;
 await query("DELETE FROM stitchworks.admin_sessions WHERE token=$1",[session.token]);
 res.setHeader("Set-Cookie","stitchworks_admin=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0");
 res.redirect(303,"/admin");
}
