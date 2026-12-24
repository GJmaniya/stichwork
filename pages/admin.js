import Head from "next/head";
import {adminSession} from "../lib/admin";
import {dashboard} from "../scripts/admin-clients.mjs";
export async function getServerSideProps({req,res,query}) {
  res.setHeader("Cache-Control","no-store");
  const session=await adminSession(req);
  if(!session) return {props:{html:null,error:query.error==="1"}};
  let html=await dashboard(query.created ? "User created." : query.deleted ? "User deleted." : query.error ? "Check the username and password and try again." : "");
  html=html.replaceAll('action="/admin/users/delete"','action="/api/admin/delete"').replaceAll('action="/admin/users"','action="/api/admin/users"').replaceAll('action="/admin/logout"','action="/api/admin/logout"').replaceAll('<form method="post"', '<form method="post"').replaceAll(/(<form[^>]*>)/g,'$1<input type="hidden" name="csrf" value="'+session.csrf+'">');
  return {props:{html,error:false}};
}
export default function Admin({html,error}) {
 return <><Head><title>Admin · Stitchworks</title><link rel="stylesheet" href="/admin.css"/></Head><header><div className="bar"><div className="brand">Stitchworks</div></div></header><main>
 <h1>{html ? "Admin dashboard" : "Admin sign in"}</h1>
 {html ? <div dangerouslySetInnerHTML={{__html:html}}/> : <form method="post" action="/api/admin/login"><label>Admin ID<input name="username" required autoComplete="username"/></label><label>Password<input name="password" type="password" required autoComplete="current-password"/></label>{error && <p role="alert">Check your admin ID and password.</p>}<button>Sign in</button></form>}
 </main></>;
}
