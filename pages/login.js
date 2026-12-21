import AccountPage from "../components/AccountPage";
import { current, issue, redirectTo } from "../lib/session";
export async function getServerSideProps({req,res,query}) {
  res.setHeader("Cache-Control","no-store");
  let session = await current(req);
  if (session?.authenticated) return redirectTo("/");
  session ||= await issue(res,false);
  return {props:{csrf:session.csrf,error:query.error === "1"}};
}
export default function Login({csrf,error}) {
  return <AccountPage title="Welcome back"><p>Sign in to manage your shop’s invoices and delivery challans.</p>
    <form action="/api/login" method="post"><input type="hidden" name="csrf" value={csrf}/>
      <label className="field"><span className="field-caption">Username</span><input name="username" autoComplete="username" required/></label>
      <label className="field"><span className="field-caption">Password</span><input type="password" name="password" autoComplete="current-password" required/></label>
      {error && <p role="alert">Check your username and password.</p>}<button className="button button-primary">Sign in</button>
    </form></AccountPage>;
}
