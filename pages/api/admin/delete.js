import {adminPost} from "../../../lib/admin";
import {deleteClient} from "../../../scripts/admin-clients.mjs";
export default async function handler(req,res) {
 if(!await adminPost(req,res))return;
 const error=await deleteClient(new URLSearchParams({clientId:req.body.clientId || "",confirmation:req.body.confirmation || ""}));
 res.redirect(303,error?"/admin?error=1":"/admin?deleted=1");
}
