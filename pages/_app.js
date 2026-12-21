import "../css/styles.css";
import Head from "next/head";
export default function App({Component,pageProps}) {
  return <><Head><meta name="viewport" content="width=device-width, initial-scale=1"/><link rel="icon" type="image/svg+xml" sizes="any" href="/favicon.svg"/><link rel="manifest" href="/manifest.webmanifest"/><link rel="apple-touch-icon" href="/icons/stitchworks-180.png"/><meta name="theme-color" content="#10312a"/>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Manrope:wght@400;500;600;700;800&display=swap"/></Head><Component {...pageProps}/></>;
}
