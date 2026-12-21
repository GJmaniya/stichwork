import Head from "next/head";
export default function AccountPage({title,wide,children}) {
  return <><Head><title>{title} · Stitchworks</title></Head>
    <main className="login-page"><section className={"login-card" + (wide ? " onboarding-card" : "")}>
      <div className="brand"><span className="brand-mark" aria-hidden="true">✳</span>Stitchworks</div>
      <h1>{title}</h1>{children}
    </section></main></>;
}
