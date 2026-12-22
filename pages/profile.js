import {useEffect,useRef} from "react";
import AccountPage from "../components/AccountPage";
import ProfileFields from "../components/ProfileFields";
import { current,redirectTo } from "../lib/session";
import { readProfile } from "../lib/db";
export async function getServerSideProps({req,res}) {
  res.setHeader("Cache-Control","no-store");
  const session = await current(req);
  if (!session?.authenticated) return redirectTo("/login");
  if (await readProfile(session.client_id)) return redirectTo("/");
  return {props:{csrf:session.csrf,legacy:session.client_id === 1}};
}
export default function Profile({csrf,legacy}) {
  const form = useRef(null);
  useEffect(()=>{
    if (!legacy) return;
    try {
      const saved = JSON.parse(localStorage.getItem("billora.profile.v1") || "{}");
      for (const field of form.current.querySelectorAll(".profile-fields [name]")) {
        if (!field.value && typeof saved?.[field.name] === "string") field.value = saved[field.name];
      }
    } catch { /* Manual entry is available if browser storage is disabled. */ }
  },[legacy]);
  return <AccountPage wide title="Complete your shop profile"><p>Confirm your details once to start creating invoices and challans.</p>
    <form ref={form} method="post" action="/api/profile"><input type="hidden" name="csrf" value={csrf}/><div className="profile-fields"><ProfileFields/></div><button className="button button-primary">Save and open dashboard</button></form>
    <form method="post" action="/api/logout"><input type="hidden" name="csrf" value={csrf}/><button className="text-button">Sign out</button></form></AccountPage>;
}
