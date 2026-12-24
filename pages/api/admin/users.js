import {adminPost} from "../../../lib/admin";
import {createClient} from "../../../scripts/admin-clients.mjs";
export default async function handler(req,res) {
 if(!await adminPost(req,res))return;
 const error=await createClient(new URLSearchParams({username:req.body.username || "",password:req.body.password || ""}));
 res.redirect(303,error?"/admin?error=1":"/admin?created=1");
}
