import { useEffect, useRef, useState } from "react";

export default function ChallanPdfUpload() {
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!file) { setUrl(""); return; }
    const link = URL.createObjectURL(file);
    setUrl(link);
    return () => URL.revokeObjectURL(link);
  }, [file]);
  function select(files) {
    setDragging(false);
    if (files.length !== 1) { setError("Choose one challan PDF at a time."); return; }
    const selected = files[0];
    if (!/\.pdf$/i.test(selected.name) || (selected.type && selected.type !== "application/pdf")) {
      setError("Please choose a PDF file."); return;
    }
    if (!selected.size || selected.size > 10 * 1024 * 1024) {
      setError("Choose a PDF between 1 byte and 10 MB."); return;
    }
    setFile(selected);
    setError("");
  }
  async function continueInvoice() {
    setBusy(true); setError("");
    try {
      const pdf = await new Promise((resolve,reject) => {
        const reader=new FileReader();
        reader.onload=() => resolve(String(reader.result).split(",")[1]);
        reader.onerror=() => reject(new Error("Could not read the selected file."));
        reader.readAsDataURL(file);
      });
      const response=await fetch("/api/import-challan",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({pdf,csrf:document.querySelector(".logout-form [name=csrf]").value})});
      if(response.redirected) throw new Error("Sign in again before importing.");
      const result=await response.json();
      if(!response.ok) throw new Error(result.error || "Could not import this PDF.");
      document.dispatchEvent(new CustomEvent("challan-pdf-imported",{detail:result}));
    } catch(error) {setError(error.message);}
    finally {setBusy(false);}
  }
  return <section className="challan-upload" aria-labelledby="challan-upload-heading">
    <h3 id="challan-upload-heading">Upload challan PDF</h3>
    <div className={"challan-dropzone" + (dragging ? " dragging" : "")}
      onDragOver={event => { event.preventDefault(); setDragging(true); }}
      onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
      onDrop={event => { event.preventDefault(); select(event.dataTransfer.files); }}>
      <span className="challan-upload-mark" aria-hidden="true">↑</span>
      <p>Drag and drop your downloaded challan PDF here</p>
      <button type="button" className="button button-outline" onClick={() => input.current.click()}>Choose PDF</button>
      <small>One PDF, up to 10 MB</small>
      <input ref={input} type="file" accept=".pdf,application/pdf" hidden aria-label="Choose challan PDF"
        onChange={event => { if (event.target.files.length) select(event.target.files); event.target.value = ""; }}/>
    </div>
    {error && <p className="challan-upload-error" role="alert">{error}</p>}
    {file && <div className="challan-upload-selected" role="status">
      <strong>{file.name}</strong>
      <div>{url && <a href={url} target="_blank" rel="noopener noreferrer">View PDF</a>}
      <button type="button" className="text-button" onClick={() => { setFile(null); setError(""); }}>Remove</button></div>
      <small>Read the challan details into your invoice, then review them before saving.</small>
      <div><button type="button" className="button button-primary"
        disabled={busy} onClick={continueInvoice}>{busy ? "Reading challan…" : "Continue to invoice"}</button></div>
    </div>}
  </section>;
}
