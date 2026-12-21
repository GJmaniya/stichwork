import { postSession, revoke } from "../../lib/session";
export default async function handler(req,res) {
  const session = await postSession(req,res);
  if (!session) return;
  await revoke(res,session);
  res.redirect(303,"/login");
}
