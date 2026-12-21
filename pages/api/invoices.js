import {database, readInvoices} from "../../lib/db";
import {current, postSession} from "../../lib/session";

function validDocument(doc) {
  return doc && typeof doc.id === "string" && doc.id.length > 0 &&
    typeof doc.number === "string" && typeof doc.customer === "string" && Array.isArray(doc.items) &&
    doc.items.every(item => item && typeof item.description === "string" && Number.isFinite(Number(item.quantity)) && Number.isFinite(Number(item.rate)));
}

export default function handler(req,res) {
  res.setHeader("Cache-Control","no-store");
  if (req.method === "GET") {
    if (!current(req)?.authenticated) return res.status(401).end();
    return res.json(readInvoices());
  }
  if (!postSession(req,res)) return;
  const {action,document:doc,id,revision} = req.body;
  const db = database();
  if (action === "delete") {
    const result = db.prepare("UPDATE sales_documents SET details=NULL,revision=revision+1 WHERE id=? AND revision=? AND details IS NOT NULL").run(id,revision);
    return res.status(result.changes ? 200 : 409).json({ok:!!result.changes});
  }
  if (!["import","save"].includes(action) || !validDocument(doc)) return res.status(422).json({error:"Invalid sales document."});
  const {revision:unused,...record} = doc;
  const details = JSON.stringify(record);
  if (action === "import") {
    // Keep the first imported copy and never restore a previously deleted bill.
    db.prepare("INSERT OR IGNORE INTO sales_documents VALUES(?,1,?)").run(record.id,details);
    return res.json({ok:true});
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const field of ["number","billNumber","challanNumber"]) {
      if (!record[field]) continue;
      const duplicate = db.prepare("SELECT 1 FROM sales_documents WHERE id<>? AND details IS NOT NULL AND json_extract(details,?)=? COLLATE NOCASE").get(record.id,"$."+field,record[field]);
      if (duplicate) {
        db.exec("ROLLBACK");
        return res.status(409).json({error:"That document number is already used. Choose a different number."});
      }
    }
    const result = revision === 0
      ? db.prepare("INSERT OR IGNORE INTO sales_documents VALUES(?,1,?)").run(record.id,details)
      : db.prepare("UPDATE sales_documents SET details=?,revision=revision+1 WHERE id=? AND revision=? AND details IS NOT NULL").run(details,record.id,revision);
    db.exec("COMMIT");
    return res.status(result.changes ? 200 : 409).json({revision:revision+1});
  } catch(error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
