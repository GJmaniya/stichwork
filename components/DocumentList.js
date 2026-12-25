export default function DocumentList({challan = false}) {
  const type = challan ? "challan" : "invoice";
  const label = challan ? "Challan" : "Invoice";
  return (
        <section className="page-section hidden" id={challan ? "challans-page" : "invoices-page"}>
          <div className="list-page-heading">
            <div><p className="eyebrow">{challan ? "DELIVERY" : "SALES"}</p><h1>{challan ? "Challan" : "Sales Bill"}<span className="heading-dot">.</span></h1><p className="subtitle">{challan ? "Create and manage delivery challans." : "Create and manage sales invoices."}</p></div>
            <div className="document-buttons"><button className="button button-primary" data-create-document={type}><span>＋</span> Create {label}</button></div>
          </div>
          <section className="panel all-invoices-panel">
            <div className="list-toolbar">
              <div className="panel-heading compact-heading"><div><h2>{challan ? "Delivery challans" : "Sales bills"} <span className="muted-count" id={type + "-all-count"}>0</span></h2></div></div>
              <div className="toolbar-controls">
                <label className="search-box"><span>⌕</span><input id={type + "-invoice-search"} type="search" placeholder={`Search ${label.toLowerCase()}s`} aria-label={`Search ${label.toLowerCase()}s`} /></label>
                <select id={type + "-status-filter"} aria-label="Filter by payment status"><option value="all">All payments</option><option value="draft">Quote</option><option value="sent">Awaiting</option><option value="partial">Partially paid</option><option value="paid">Paid</option></select>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>{challan ? "CHALLAN" : "ORDER"}</th><th>CUSTOMER</th><th>DATE</th><th>AMOUNT</th>{!challan && <th>DAY</th>}<th>PAYMENT</th><th></th></tr></thead>
                <tbody id={type + "-all-invoices"}></tbody>
              </table>
              <div className="empty-state hidden" id={type + "-list-empty"}>
                <div className="empty-illustration">⌕</div>
                <strong id={type + "-list-empty-title"}>No orders yet</strong>
                <p id={type + "-list-empty-copy"}>Orders you create will show up here.</p>
                
              </div>
            </div>
          </section>
          <footer className="page-footer"><span>Made for the work you stitch.</span><span>Stitchworks <span className="footer-dot">●</span> Every order, in line.</span></footer>
        </section>
  );
}
