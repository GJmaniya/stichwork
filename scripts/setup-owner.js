import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { query } from "../lib/db.js";
import { hashPassword } from "../lib/password.js";

if ((await query("SELECT id FROM stitchworks.owner WHERE id=1")).rows.length) {
  console.log("The shop owner account is already configured.");
} else {
  let hidden=false;
  const output=new Writable({write(chunk,encoding,done){if(!hidden) process.stdout.write(chunk);done();}});
  const rl=createInterface({input:process.stdin,output,terminal:Boolean(process.stdin.isTTY)});
  try {
    const username=(await rl.question("Owner username: ")).trim();
    process.stdout.write("Choose a password: ");
    hidden=true;
    const password=await rl.question("");
    process.stdout.write("\nConfirm password: ");
    const confirmation=await rl.question("");
    process.stdout.write("\n");
    if (!username || !password || password!==confirmation) throw new Error("Enter a username and matching nonempty passwords.");
    await query("INSERT INTO stitchworks.owner(id,username,password_hash) VALUES(1,$1,$2)", [username,await hashPassword(password)]);
    console.log("Owner account created.");
  } finally { rl.close(); }
}
