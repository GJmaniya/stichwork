import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { database } from "../lib/db.js";
import { hashPassword } from "../lib/password.js";
const db=database();
if (db.prepare("SELECT id FROM owner WHERE id=1").get()) {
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
    db.prepare("INSERT INTO owner VALUES(1,?,?)").run(username,await hashPassword(password));
    console.log("Owner account created.");
  } finally { rl.close(); }
}
