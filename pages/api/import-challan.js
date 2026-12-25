import {mkdtemp,writeFile,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {postSession} from "../../lib/session";
import {parseChallan} from "../../lib/challan-import";
const run = promisify(execFile);
export const config = {api:{bodyParser:{sizeLimit:"15mb"}}};
export default async function handler(req,res) {
  if (!await postSession(req,res)) return;
  const encoded=req.body.pdf;
  if(typeof encoded!=="string" || encoded.length>14000000) return res.status(422).json({error:"Choose a PDF up to 10 MB."});
  const bytes=Buffer.from(encoded,"base64");
  if(!bytes.length || bytes.length>10*1024*1024 || !bytes.subarray(0,5).equals(Buffer.from("%PDF-"))) return res.status(422).json({error:"The selected file is not a valid PDF."});
  const directory=await mkdtemp(join(tmpdir(),"stitch-challan-"));
  try {
    const file=join(directory,"challan.pdf");
    await writeFile(file,bytes,{mode:0o600});
    const options={timeout:45000,maxBuffer:2*1024*1024};
    let {stdout:text}=await run("pdftotext",["-f","1","-l","1","-layout",file,"-"],options);
    if(text.trim().length<40) {
      const image=join(directory,"page");
      await run("pdftoppm",["-f","1","-singlefile","-scale-to","2000","-png",file,image],options);
      text=(await run("tesseract",[image+".png","stdout","--psm","6"],options)).stdout;
    }
    const source=parseChallan(text);
    // Import the recipient and items for review. Taxes are entered in the invoice form.
    res.json(source);
  } catch(error) {
    res.status(422).json({error:error.code==="ENOENT" ? "PDF reading needs Poppler and Tesseract installed on this server." : error.message?.startsWith("Could not") ? error.message : "Could not read this PDF. Try an unlocked, clear challan PDF."});
  } finally {await rm(directory,{recursive:true,force:true});}
}
