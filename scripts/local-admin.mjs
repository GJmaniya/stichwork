import http from "node:http";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { timingSafeEqual, randomBytes, createHash } from "node:crypto";
import {dashboard,createClient,deleteClient} from "./admin-clients.mjs";

const credentials = readFileSync(join(homedir(), ".local/share/stitchworks-admin/admin-login.txt"), "utf8");
const match = /^Admin ID: ([^\r\n]+)\r?\nPassword: ([^\r\n]+)\r?\n?$/.exec(credentials);
if (!match) throw new Error("Check the local admin credentials file.");
const host = "127.0.0.1:5011";
const sessions = new Map();
const ttl = 3600;
const digest = value => createHash("sha256").update(value).digest();
const expected = digest(JSON.stringify(match.slice(1)));
const cookie = (value, age) => `sw_local_admin=${value}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${age}`;
const timer = setInterval(() => {
  for (const [key, expires] of sessions) if (expires <= Date.now()) sessions.delete(key);
}, 60000);
timer.unref();

const styles = readFileSync(new URL("./local-admin.css", import.meta.url), "utf8");

function page(res, title, body, status = 200) {
  res.writeHead(status, {"Content-Type":"text/html; charset=utf-8"}).end(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · Stitchworks</title>
<style>${styles}</style></head><body class="${title === "Admin dashboard" ? "workspace" : "account"}"><header><div class="bar"><div class="brand"><span class="mark" aria-hidden="true">✳</span>Stitchworks</div>${title === "Admin dashboard" ? '<form method="post" action="/admin/logout"><button class="logout">Sign out</button></form>' : ""}</div></header><main><h1>${title}</h1>${body}</main></body></html>`);
}
function login(res, failed = false) {
  page(res,"Admin sign in",`<form method="post" action="/admin/login">
<label for="id">Admin ID</label><input id="id" name="id" required autocomplete="username" autocapitalize="none" spellcheck="false">
<label for="password">Password</label><input id="password" name="password" type="password" required autocomplete="current-password">
${failed ? '<p class="error" role="alert">Check your admin ID and password.</p>' : ''}
<button>Sign in</button></form>`, failed ? 401 : 200);
}

async function handle(req,res) {
  res.setHeader("Cache-Control","no-store");
  res.setHeader("Content-Security-Policy","default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");
  if (req.headers.host !== host) return res.writeHead(404).end();
  const token = /(?:^|;\s*)sw_local_admin=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || "")?.[1];
  if (req.method === "GET" && ["/admin","/admin?created","/admin?deleted"].includes(req.url)) {
    if (!(sessions.get(token) > Date.now())) return login(res);
    return page(res,"Admin dashboard",await dashboard(req.url.endsWith("?created") ? "User created." : req.url.endsWith("?deleted") ? "User deleted." : ""));

  }
  if (req.method !== "POST" || !["/admin/login","/admin/logout","/admin/users","/admin/users/delete"].includes(req.url)) return res.writeHead(404).end();
  if (req.headers.origin !== "http://" + host) return res.writeHead(403).end();
  if (req.url === "/admin/logout") {
    sessions.delete(token);
    res.setHeader("Set-Cookie",cookie("",0));
  } else {
    if (req.url.startsWith("/admin/users") && !(sessions.get(token) > Date.now())) return res.writeHead(403).end();
    const chunks = [];
    let size = 0;
    try {
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 4096) return res.writeHead(413).end();
        chunks.push(chunk);
      }
    } catch { return res.destroy(); }
    const fields = new URLSearchParams(Buffer.concat(chunks).toString());
    if (req.url === "/admin/users/delete") {
      const error = await deleteClient(fields);
      if (error) return page(res,"Admin dashboard",await dashboard(error),422);
      return res.writeHead(303,{Location:"/admin?deleted"}).end();
    }
    if (req.url === "/admin/users") {
      const error = await createClient(fields);
      if (error) return page(res,"Admin dashboard",await dashboard(error),422);
      return res.writeHead(303,{Location:"/admin?created"}).end();
    }
    const supplied = digest(JSON.stringify([fields.get("id"),fields.get("password")]));
    if (!timingSafeEqual(expected,supplied)) return login(res,true);
    sessions.delete(token);
    const fresh = randomBytes(32).toString("hex");
    sessions.set(fresh,Date.now() + ttl * 1000);
    res.setHeader("Set-Cookie",cookie(fresh,ttl));
  }
  res.writeHead(303,{Location:"/admin"}).end();
}
http.createServer((req,res) => handle(req,res).catch(error => {
  console.error(error.message);
  if (!res.headersSent) page(res,"Request failed","<p>Check the database connection and try again.</p>",500);
  else res.destroy();
})).listen(5011,"127.0.0.1");
