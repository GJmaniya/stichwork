import {query, transaction, lockDocuments, documentField, readInvoices} from "../../lib/db";
import {current, postSession} from "../../lib/session";

function validDocument(doc) {
  return doc && typeof doc.id === "string" && doc.id.length > 0 &&
    typeof doc.number === "string" && typeof doc.customer === "string" && Array.isArray(doc.items) &&
    doc.items.every(item => item && typeof item.description === "string" && Number.isFinite(Number(item.quantity)) && Number.isFinite(Number(item.rate)));
}

export default async function handler(req,res) {
  res.setHeader("Cache-Control","no-store");
  if (req.method === "GET") {
    const session = await current(req);
    if (!session?.authenticated) return res.status(401).end();
    return res.json(await readInvoices(session.client_id));
  }
  const session = await postSession(req,res);
  if (!session) return;
  const {action,document:doc,id,revision} = req.body;
  if (action === "delete") {
    const result = await query("UPDATE stitchworks.sales_documents SET details=NULL,revision=revision+1 WHERE id=$1 AND revision=$2 AND client_id=$3 AND details IS NOT NULL", [id,revision,session.client_id]);
    return res.status(result.rowCount ? 200 : 409).json({ok:!!result.rowCount});
  }
  if (!["import","save"].includes(action) || !validDocument(doc)) return res.status(422).json({error:"Invalid sales document."});
  const {revision:unused,...record} = doc;
  const details = JSON.stringify(record);
  const insert = "INSERT INTO stitchworks.sales_documents (id,revision,details,client_id) VALUES($1,1,$2,$3) ON CONFLICT(client_id,id) DO NOTHING";
  if (action === "import") {
    await query(insert, [record.id, details,session.client_id]);
    return res.json({ok:true});
  }
  const outcome = await transaction(async run => {
    await lockDocuments(run);
    for (const field of ["number","billNumber","challanNumber"]) {
      if (!record[field]) continue;
      const duplicate = await run(
        `SELECT 1 FROM stitchworks.sales_documents WHERE id<>$1 AND LOWER(${documentField(field)})=LOWER($2) AND client_id=$3 LIMIT 1`,
        [record.id, String(record[field]),session.client_id]
      );
      if (duplicate.rows.length) return { status:409, body:{error:"That document number is already used. Choose a different number."} };
    }
    const result = revision === 0
      ? await run(insert, [record.id,details,session.client_id])
      : await run("UPDATE stitchworks.sales_documents SET details=$1,revision=revision+1 WHERE id=$2 AND revision=$3 AND client_id=$4 AND details IS NOT NULL", [details,record.id,revision,session.client_id]);
    return { status:result.rowCount ? 200 : 409, body:{revision:revision+1} };
  });
  return res.status(outcome.status).json(outcome.body);
}
