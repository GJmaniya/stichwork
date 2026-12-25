export const sections = [
  ["overview", "Dashboard", "dashboard"], ["invoices", "Sales Bill", "sales-bill"],
  ["challans", "Challan", "challan"],
  ["purchases", "Purchase Bill", "purchase-bill"], ["parties", "Manage Party", "manage-party"],
  ["products", "Product", "product"], ["expenses", "Expense Tracker", "expense-tracker"], ["reports", "Report", "report"], ["about", "About", "ⓘ"],
];

export default function WorkspaceSections() {
  return sections.filter(([id]) => !["overview","invoices","challans"].includes(id)).map(([id,title]) => <section className="page-section hidden" key={id} id={id+"-page"}>
    <h1>{title}</h1>
    {["purchases","expenses"].includes(id) && <form className="workspace-entry panel" data-entry={id}>
      {id === "expenses" && <label className="field">Expense description<input name="name" maxLength={120} required/></label>}
      <label className="field">Date<input name="date" type="date" required/></label>
      {id === "purchases" && <>
        <label className="field">Product<input name="product" maxLength={200} required/></label>
        <label className="field">Item code<input name="itemCode" maxLength={60} required/></label>
        <label className="field">Quantity<input name="quantity" inputMode="decimal" pattern="[0-9]+([.][0-9]+)?" defaultValue="1" required/></label>
        <label className="field">Unit<input name="unit" maxLength={30} defaultValue="Mtr" required/></label>
        <label className="field">Rate (₹)<input name="rate" inputMode="decimal" pattern="[0-9]+([.][0-9]+)?" required/></label>
        <label className="field">Discount (%)<input name="discount" inputMode="decimal" pattern="[0-9]+([.][0-9]+)?" defaultValue="0" required/></label>
      </>}
      <label className="field">Amount (₹)<input name="amount" type={id === "purchases" ? "text" : "number"} readOnly={id === "purchases"} defaultValue={id === "purchases" ? "0.00" : undefined} min="0.01" step="0.01" required/></label>
      <button className="button button-primary">{id === "purchases" ? "Add purchase bill" : "Add expense"}</button>
    </form>}
    {id === "parties" && <form className="workspace-entry panel" data-entry="parties">
      <label className="field">Party name<input name="name" maxLength={100} list="saved-customers" required/></label>
      {["address","gstin","pan","state","city"].map(key=><label className="field" key={key}>{["gstin","pan"].includes(key)?key.toUpperCase():key[0].toUpperCase()+key.slice(1)}<input name={key} maxLength={{address:300,gstin:20,pan:10,state:60,city:60}[key]}/></label>)}
      <button className="button button-primary">Save party</button>
    </form>}
    {id === "parties" && <label className="field party-search">Search parties<input id="party-search" type="search" placeholder="Name, address, city, state, GSTIN or PAN" aria-controls="parties-records"/></label>}
    {id === "about" ? <article className="panel workspace-about">
      <p className="about-name">Stitchworks</p>
      <h2>Your shop, organised.</h2>
      <p>Stitchworks helps embroidery businesses manage their daily paperwork, from customer details and delivery challans to invoices and payments.</p>
      <div className="about-features">
        <section><h3>Invoices and challans</h3><p>Create a manual invoice or use details from an existing challan. Print or download your documents, and record payments against your bills.</p></section>
        <section><h3>Customers and products</h3><p>Save party details for reuse and review products from your documents, keeping information close to your next bill.</p></section>
        <section><h3>Purchases and expenses</h3><p>Record purchase bills and business expenses, then use reports to review your shop’s activity.</p></section>
        <section><h3>Your workspace</h3><p>Access your shop through the account provided by your administrator. Your invoices, challans and shop profile belong to your client account.</p></section>
      </div>

    </article> : <div className="panel workspace-records" id={id+"-records"}></div>}
  </section>);
}
