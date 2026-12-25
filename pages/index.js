import ChallanPdfUpload from "../components/ChallanPdfUpload";
import SupportContact from "../components/SupportContact";
import DocumentList from "../components/DocumentList";
import WorkspaceSections, { sections } from "../components/WorkspaceSections";
import Head from "next/head";
import Script from "next/script";
import ProfileFields from "../components/ProfileFields";
import {current, redirectTo} from "../lib/session";
import {readProfile,readInvoices} from "../lib/db";
export async function getServerSideProps({req,res}) {
  res.setHeader("Cache-Control","no-store");
  const session=await current(req);
  if (!session?.authenticated) return redirectTo("/login");
  const profile=await readProfile(session.client_id);
  if (!profile) return redirectTo("/profile");
  return {props:{profile,csrf:session.csrf,clientId:session.client_id,documents:await readInvoices(session.client_id)}};
}
export default function Dashboard({profile = {}, csrf, clientId, documents = []}) {
  return <><Head><title>Stitchworks — Embroidery orders</title></Head>
    <script data-client={clientId} id="sales-documents" type="application/json" dangerouslySetInnerHTML={{__html:JSON.stringify(documents).replace(/</g,"\\u003c")}}/>
    <script id="shop-profile" type="application/json" dangerouslySetInnerHTML={{__html:JSON.stringify(profile).replace(/</g,"\\u003c")}}/>

    <div className="app-shell">
      <aside className="sidebar" id="workspace-sidebar">
        <a className="brand" href="#" aria-label="Stitchworks home">
          <span className="brand-mark">✳</span>
          <span>stitchworks<span className="brand-period">.</span></span>
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          {sections.map(([id,title,icon]) => <button key={id} type="button" className={"nav-link" + (id==="overview" ? " active" : "")} data-page={id} data-title={title} title={title} aria-label={title} aria-current={id==="overview" ? "page" : undefined}>
            <span className="nav-icon" aria-hidden="true">{["dashboard","sales-bill","challan","purchase-bill","manage-party","product","expense-tracker","report"].includes(icon) ? <img className="nav-icon-image" src={`/icons/${icon}.png`} alt=""/> : icon}</span><span className="nav-title">{title}</span>{id==="invoices" && <span className="nav-count" id="nav-invoice-count">0</span>}
          </button>)}
        </nav>
        <div className="sidebar-bottom">
          <form method="post" action="/api/logout" className="logout-form"><input type="hidden" name="csrf" value={csrf}/><button className="text-button" aria-label="Sign out of Stitchworks">Sign out</button></form>
          <div className="help-card">
            <div className="help-icon">✳</div>
            <strong>Need a hand?</strong>
            <span>Keep each custom stitch, deadline, and payment manage in one place.</span>
          </div>
          <button id="install-app" className="install-app" type="button" aria-label="Install Stitchworks" title="Install Stitchworks">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12V5H3v13h10M1 21h12m5-7v8m-4-4 4 4 4-4"/></svg>
            <span>Install app</span>
          </button>
          <button className="profile-button" id="business-settings" aria-label="Business settings">
            <span className="avatar">B</span>
            <span className="profile-copy"><strong id="sidebar-business">Your business</strong><small>Business profile</small></span>
            <span className="profile-menu">···</span>
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar hidden" id="workspace-topbar">
          <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong id="page-title">Dashboard</strong></div>
          <div className="topbar-actions">
            <span className="today-label" id="today-label"></span>
            <SupportContact/>
            <div className="document-buttons"><button className="button button-primary button-small" id="create-invoice-top"><span>＋</span> Create Invoice</button></div>
          </div>
        </header>

        <section className="page-section" id="overview-page">
          <p className="eyebrow">YOUR STUDIO</p>
          <h1>Workspace<span className="heading-dot">.</span></h1>
          <p className="subtitle">Everything for your embroidery orders, in one place.</p>
          <nav className="workspace-shortcuts" aria-label="Workspace sections">
            {sections.slice(1).map(([id,title,icon]) => (
              <button type="button" key={id} data-workspace-shortcut={id}>
                <span className="shortcut-icon" aria-hidden="true">{["dashboard","sales-bill","challan","purchase-bill","manage-party","product","expense-tracker","report"].includes(icon) ? <img className="shortcut-icon-image" src={`/icons/${icon}.png`} alt=""/> : icon}</span>
                <strong>{title}</strong><span aria-hidden="true">→</span>
              </button>
            ))}
          </nav>
        </section>

        <DocumentList/>
        <DocumentList challan/>
        <WorkspaceSections/>
      </main>
    </div>

    <dialog className="modal" id="invoice-source-dialog" aria-labelledby="source-title">
      <div className="modal-card">
        <div className="modal-heading"><h2 id="source-title">Create invoice</h2><button type="button" className="icon-button" data-close="invoice-source-dialog" aria-label="Close">×</button></div>
        <div className="document-buttons"><button type="button" className="button button-outline" id="manual-invoice">Manual invoice</button><button type="button" className="button button-primary" id="challan-invoice">Challan invoice</button></div>
        <div className="hidden" id="source-picker"><ChallanPdfUpload/>
          <label className="field">Search challans<input type="search" id="source-search" placeholder="Company, date, challan number, or product/service" /></label>
          <div id="source-results" aria-label="Matching challans" role="group"></div>
          <p id="source-empty" className="hidden">Create a challan first, or choose Manual invoice.</p>
        </div>
      </div>
    </dialog>
    <dialog className="modal" id="invoice-dialog">
      <form className="modal-card invoice-form" id="invoice-form">
        <div className="modal-heading">
          <div><p className="eyebrow">EMBROIDERY ORDER</p><h2 id="form-title">Create Invoice</h2></div>
          <button className="icon-button" type="button" data-close="invoice-dialog" aria-label="Close">×</button>
        </div>
        <div className="document-form-body">
          <div className="form-grid">
            <datalist id="saved-customers"></datalist>
            <fieldset className="party-section bill-party full-field">
              <legend>Bill customer details</legend>
              <div className="party-grid">
                <label className="field full-field"><span className="field-caption">Bill customer / firm name</span><input name="customer" list="saved-customers" required maxLength="100" placeholder="e.g. Keshav Arts" /></label>
                <label className="field full-field">Customer address<textarea name="customerAddress" rows="2" maxLength="300" placeholder="Street, market, city, state"></textarea></label>
                <label className="field">Customer GSTIN<input name="customerGstin" maxLength="20" placeholder="GST registration number" /></label>
                <label className="field">Customer PAN<input name="customerPan" maxLength="10" placeholder="PAN" /></label>
                <label className="field">Customer state<input name="customerState" maxLength="60" placeholder="e.g. Gujarat" /></label>
                <label className="field">Customer city<input name="customerCity" maxLength="60" placeholder="e.g. Surat" /></label>
              </div>
            </fieldset>
            <fieldset className="party-section challan-party full-field">
              <legend>Challan customer details</legend>
              <div className="party-section-heading">
                <span>Enter a different recipient only when it differs from the bill customer.</span>
                <button className="text-button copy-bill-party" id="copy-bill-party" type="button">Use bill customer details</button>
              </div>
              <div className="party-grid">
                <label className="field"><span className="field-caption">Challan party name</span><input name="deliveryName" list="saved-customers" maxLength="100" placeholder="Recipient firm or person" /></label>
                <label className="field full-field">Challan party address<textarea name="deliveryAddress" rows="2" maxLength="300" placeholder="Delivery address"></textarea></label>
                <label className="field">Challan party GSTIN<input name="deliveryGstin" maxLength="20" placeholder="GST registration number" /></label>
              </div>
            </fieldset>
            <label className="field"><span className="field-caption">Order number</span><input name="number" required maxLength="40" /></label>
            <label className="field"><span className="field-caption">Challan number</span><input name="challanNumber" required maxLength="40" /></label>
            <label className="field"><span className="field-caption">Bill number</span><input name="billNumber" required maxLength="40" /></label>
            <label className="field"><span className="field-caption">Challan date</span><input name="challanDate" type="date" required /></label>
            <label className="field"><span className="field-caption">Bill date</span><input name="billDate" type="date" required /></label>
          </div>
          <div className="items-heading"><h3>Invoice / challan items</h3><span>Product codes, units, quantities, and rates</span></div>
          <div id="line-items"></div>
          <button className="add-item-button" id="add-item" type="button">＋ Add line item</button>
          <div className="form-bottom">
            <div className="tax-inputs">
              <label className="field">Discount <span className="input-suffix"><input name="discountRate" type="text" inputMode="decimal" pattern="0*(?:100(?:[.]0{1,2})?|[0-9]{1,2}(?:[.][0-9]{0,2})?|[.][0-9]{1,2})" title="Enter 0 to 100 with up to two decimal places" defaultValue="0" /><span>%</span></span></label>
              <label className="field">CGST <span className="input-suffix"><input name="cgstRate" type="text" inputMode="decimal" pattern="0*(?:100(?:[.]0{1,2})?|[0-9]{1,2}(?:[.][0-9]{0,2})?|[.][0-9]{1,2})" title="Enter 0 to 100 with up to two decimal places" defaultValue="0" /><span>%</span></span></label>
              <label className="field">SGST <span className="input-suffix"><input name="sgstRate" type="text" inputMode="decimal" pattern="0*(?:100(?:[.]0{1,2})?|[0-9]{1,2}(?:[.][0-9]{0,2})?|[.][0-9]{1,2})" title="Enter 0 to 100 with up to two decimal places" defaultValue="0" /><span>%</span></span></label>
            </div>
            <div className="totals-box challan-total-box hidden"><div className="grand-total"><span>Total</span><strong id="challan-total-preview">₹0</strong></div></div>
            <div className="totals-box invoice-total-box"><div><span>Sub total</span><strong id="subtotal-preview">₹0</strong></div><div><span>Discount</span><strong id="discount-preview">₹0</strong></div><div><span>CGST + SGST</span><strong id="tax-preview">₹0</strong></div><div className="grand-total"><span>Net amount</span><strong id="total-preview">₹0</strong></div><div><span>Round amount</span><strong id="round-preview">₹0</strong></div></div>
          </div>
          <label className="field notes-field">Remarks / invoice notes <span className="optional">(optional)</span><textarea name="notes" rows="2" maxLength="500" placeholder="Remarks, payment terms, or customer notes"></textarea></label>
          <label className="field copy-type-field">Invoice copy<select name="copyType"><option value="Original">Original</option><option value="Duplicate">Duplicate</option><option value="Triplicate">Triplicate</option></select></label>
        </div>
        <div className="modal-actions"><button className="button button-outline" type="button" data-close="invoice-dialog">Cancel</button><button className="button button-soft" type="submit" name="saveAs" value="draft">Save as quote</button><button className="button button-primary" type="submit" name="saveAs" value="sent">Save order &amp; send bill</button></div>
      </form>
    </dialog>

    <dialog className="modal" id="payment-dialog" aria-labelledby="payment-title">
      <form className="modal-card" id="payment-form">
        <div className="modal-heading"><div><h2 id="payment-title">Record payment</h2><p id="payment-bill"></p></div><button className="icon-button" type="button" data-close="payment-dialog" aria-label="Close">×</button></div>
        <div className="form-grid">
          <label className="field"><span className="field-caption">Payment date</span><input name="date" type="date" required/></label>
          <label className="field">Payment amount due (₹)<input name="due" readOnly/></label>
          <label className="field"><span className="field-caption">Payment mode</span><select name="mode" required defaultValue=""><option value="" disabled>Select payment mode</option>{["Cheque","Cash","Online","Other"].map(mode => <option key={mode}>{mode}</option>)}</select></label>
          <label className="field"><span className="field-caption">Settlement amount (₹)</span><input name="settlement" type="number" min="0.01" step="0.01"/></label>
          <label className="field full-field">Note (optional)<textarea name="note" rows={2} maxLength={500}/></label>
        </div>
        <p id="payment-balance" aria-live="polite"></p>
        <div className="modal-actions"><button type="button" className="button button-outline" data-close="payment-dialog">Cancel</button><button className="button button-primary">Save payment</button></div>
      </form>
    </dialog>

    <dialog className="modal" id="detail-dialog">
      <div className="modal-card detail-card">
        <div className="modal-heading"><div><p className="eyebrow">ORDER DETAILS</p><h2 id="detail-title">Order</h2></div><button className="icon-button" type="button" data-close="detail-dialog" aria-label="Close">×</button></div>
        <div id="invoice-detail"></div>
      </div>
    </dialog>

    <dialog className="modal" id="settings-dialog">
      <form className="modal-card settings-card" id="settings-form" action="/api/profile" method="post">
        <div className="modal-heading"><div><p className="eyebrow">YOUR STUDIO</p><h2>Shop profile</h2></div><button className="icon-button" type="button" data-close="settings-dialog" aria-label="Close">×</button></div>
        <p className="settings-intro">These details appear on printed order bills.</p>
        <input type="hidden" name="csrf" value={csrf}/>
        <div className="profile-fields"><ProfileFields profile={profile}/></div>
        <div className="modal-actions"><button className="button button-outline" type="button" data-close="settings-dialog">Cancel</button><button className="button button-primary" type="submit">Save profile</button></div>
      </form>
    </dialog>

    <dialog className="modal" id="install-help" aria-labelledby="install-title">
      <form method="dialog" className="modal-card">
        <div className="modal-heading"><h2 id="install-title">Install Stitchworks</h2><button className="icon-button" aria-label="Close">×</button></div>
        <p id="install-steps"></p>
      </form>
    </dialog>
    <div className="toast" id="toast" role="status" aria-live="polite"></div>
  
    <Script src="/js/install.js" />
    <Script src="/js/challan.js" />
    <Script src="/js/app.js" />
  </>;
}
