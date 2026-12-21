export const sections = [
  ["overview", "Dashboard", "dashboard"], ["invoices", "Sales Bill", "sales-bill"],
  ["challans", "Challan", "challan"],
  ["purchases", "Purchase Bill", "purchase-bill"], ["parties", "Manage Party", "manage-party"],
  ["products", "Product", "product"], ["expenses", "Expense Tracker", "expense-tracker"], ["reports", "Report", "report"],
];

export default function WorkspaceSections() {
  return sections.filter(([id]) => !["overview","invoices","challans"].includes(id)).map(([id,title]) => <section className="page-section hidden" key={id} id={id+"-page"}>
    <h1>{title}</h1>
    {["purchases","expenses"].includes(id) && <form className="workspace-entry panel" data-entry={id}>
      <label className="field">{id === "purchases" ? "Supplier" : "Expense description"}<input name="name" maxLength={120} required/></label>
      {id === "purchases" && <label className="field">Bill number<input name="number" maxLength={40} required/></label>}
      <label className="field">Date<input name="date" type="date" required/></label>
      <label className="field">Amount (₹)<input name="amount" type="number" min="0.01" step="0.01" required/></label>
      <button className="button button-primary">{id === "purchases" ? "Add purchase bill" : "Add expense"}</button>
    </form>}
    {id === "parties" && <form className="workspace-entry panel" data-entry="parties">
      <label className="field">Party name<input name="name" maxLength={100} list="saved-customers" required/></label>
      {["address","gstin","pan","state","city"].map(key=><label className="field" key={key}>{["gstin","pan"].includes(key)?key.toUpperCase():key[0].toUpperCase()+key.slice(1)}<input name={key} maxLength={{address:300,gstin:20,pan:10,state:60,city:60}[key]}/></label>)}
      <button className="button button-primary">Save party</button>
    </form>}
    <div className="panel workspace-records" id={id+"-records"}></div>
  </section>);
}
