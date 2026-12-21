import { query } from "../../lib/db";
import { postSession } from "../../lib/session";
import { fields } from "../../lib/fields";
export default async function handler(req,res) {
  if (!await postSession(req,res)) return;
  const profile = {};
  for (const [name,label,limit] of fields) {
    const value = req.body[name];
    if (typeof value !== "string" || !value.trim() || value.trim().length > limit) return res.status(422).send("Please check the field: " + label);
    profile[name] = value.trim();
  }
  await query("INSERT INTO stitchworks.shop_profile VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET details=excluded.details", [JSON.stringify(profile)]);
  res.redirect(303,"/");
}
