import { useEffect, useRef, useState } from "react";

function ContactIcon({ whatsapp = false }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    {whatsapp ? <>
      <path d="M20 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-4.2A8.5 8.5 0 1 1 20 11.5Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/>
      <path d="M8 7.5c0 4 2.5 6.5 6.5 7l1-2-2-1-1 1c-1.5-.7-2.3-1.5-3-3l1-1-1-2-1.5 1Z" fill="currentColor"/>
    </> : <path d="m7 3 3 4-2 2c1.2 3 2.8 4.6 6 6l2-2 5 3c-1 5-4 5-7 3C7 16 4 12 3 7c0-2 1-3 4-4Z" fill="currentColor"/>}
  </svg>;
}

export default function SupportContact() {
  const popup = useRef(null);
  useEffect(() => {
    function dismissOutside(event) {
      if (popup.current && !popup.current.contains(event.target)) popup.current.open = false;
    }
    function dismissOnEscape(event) {
      if (event.key === "Escape" && popup.current?.open) {
        popup.current.open = false;
        popup.current.querySelector("summary").focus();
      }
    }
    document.addEventListener("click", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("click", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, []);
  const [mode, setMode] = useState("call");
  const whatsapp = mode === "whatsapp";
  return <details ref={popup} className="support-contact">
    <summary>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 14v-3a8 8 0 0 1 16 0v3M4 11H3v7h4v-7H4Zm16 0h1v7h-4v-7h3Zm0 7c0 3-4 3-6 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        <circle cx="19" cy="4" r="3" fill="#16b989" stroke="white"/>
      </svg>
      Support
    </summary>
    <div className="support-options">
      <h3>Customer Support</h3>
      <div className="support-modes" role="group" aria-label="Contact method">
        <button type="button" aria-pressed={!whatsapp} onClick={() => setMode("call")}><ContactIcon/>Call</button>
        <button type="button" aria-pressed={whatsapp} onClick={() => setMode("whatsapp")}><ContactIcon whatsapp/>WhatsApp</button>
      </div>
      <a className="support-number" href={whatsapp ? "https://wa.me/919265161324" : "tel:+919265161324"} target={whatsapp ? "_blank" : undefined} rel={whatsapp ? "noopener noreferrer" : undefined} aria-label={(whatsapp ? "WhatsApp " : "Call ") + "+91 92651 61324"}>
        <span className="support-number-icon"><ContactIcon whatsapp={whatsapp}/></span>
        <strong>+91 92651 61324</strong><span aria-hidden="true">→</span>
      </a>
    </div>
  </details>;
}
