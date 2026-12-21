import { database } from "../../lib/db";
import { postSession } from "../../lib/session";
import { fields } from "../../lib/fields";
export default function handler(req,res) {
  if (!postSession(req,res)) return;
  const profile = {};
  for (const [name,label,limit] of fields) {
    const value = req.body[name];
    if (typeof value !== "string" || !value.trim() || value.trim().length > limit) return res.status(422).send("Please check the field: " + label);
    profile[name] = value.trim();
  }
  database().prepare("INSERT OR REPLACE INTO shop_profile VALUES(1,?)").run(JSON.stringify(profile));
  res.redirect(303,"/");
}
