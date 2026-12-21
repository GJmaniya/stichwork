import { postSession, revoke } from "../../lib/session";
export default function handler(req,res) {
  const session = postSession(req,res);
  if (!session) return;
  revoke(res,session);
  res.redirect(303,"/login");
}
