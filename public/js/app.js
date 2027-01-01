const clientId = document.getElementById("sales-documents").dataset.client;
const storagePrefix = clientId === "1" ? "" : "client." + clientId + ".";
const STORAGE_KEY = storagePrefix + "billora.invoices.v1";
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const byId = (id) => document.getElementById(id);
let invoices = JSON.parse(byId("sales-documents").textContent);
let syncVersion = 0;
let savingDocument = false;
let activeInvoiceId = null;
let toastTimer;

function loadInvoices() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved.filter(isValidInvoice) : [];
  } catch (error) {
    console.error("Could not read saved invoices.", error);
    return [];
  }
}

function isValidInvoice(invoice) {
  return invoice && typeof invoice.id === "string" && typeof invoice.number === "string" &&
    typeof invoice.customer === "string" && Array.isArray(invoice.items);
}

async function invoiceRequest(payload) {
  const response = await fetch("/api/invoices", payload ? {
    method: "POST", headers: {"Content-Type":"application/json"},
    body: JSON.stringify({...payload, csrf:document.querySelector(".logout-form [name=csrf]").value})
  } : {cache:"no-store"});
  if (response.redirected || response.status === 401) throw new Error("Sign in again to sync your bills.");
  if (!response.ok) {
    const problem = await response.json().catch(() => ({}));
    throw new Error(problem.error || (response.status === 409 ? "This bill changed on another device. Close and reopen it before retrying." : "Could not sync bills. Please retry."));
  }
  return response.json();
}

async function refreshInvoices() {
  const version = ++syncVersion;
  try {
    const records = await invoiceRequest();
    if (version !== syncVersion || savingDocument) return;
    invoices = records;
    for (const record of records) rememberParties(customers, record, true);
    render();
  } catch (error) { showToast(error.message); }
}

async function persistDocument(payload) {
  if (savingDocument) return false;
  savingDocument = true;
  ++syncVersion;
  try {
    const result = await invoiceRequest(payload);
    if (payload.action === "delete") invoices = invoices.filter(item => item.id !== payload.id);
    else {
      const saved = {...payload.document, revision:result.revision};
      const index = invoices.findIndex(item => item.id === saved.id);
      if (index < 0) invoices.push(saved);
      else invoices[index] = saved;
    }
    return true;
  } catch (error) {
    showToast(error.message);
    return false;
  } finally { savingDocument = false; }
}

async function importBrowserBills() {
  try {
    for (const document of loadInvoices()) await invoiceRequest({action:"import",document});
    await refreshInvoices();
  } catch (error) { showToast("Browser bills could not sync. Reload to retry."); }
}

const CUSTOMER_KEY = storagePrefix + "billora.customers.v1";
const partyFields = {
  customer: { address: "customerAddress", gstin: "customerGstin", pan: "customerPan", state: "customerState", city: "customerCity" },
  deliveryName: { address: "deliveryAddress", gstin: "deliveryGstin" },
};
const customerKey = name => name.trim().replace(/\s+/g, " ").toLowerCase();

function rememberParties(directory, record, importing = false) {
  for (const [field, details] of Object.entries(partyFields)) {
    if (field === "customer" && record.documentType === "challan") continue;
    const name = record[field]?.trim();
    if (!name) continue;
    const key = customerKey(name);
    const customer = { ...directory.get(key), name };
    for (const [property, input] of Object.entries(details)) {
      if (!importing || record[input]) customer[property] = record[input] || "";
    }
    directory.set(key, customer);
  }
}

function loadCustomers() {
  const directory = new Map();
  for (const invoice of invoices) rememberParties(directory, invoice, true);
  try {
    for (const customer of JSON.parse(localStorage.getItem(CUSTOMER_KEY) || "[]")) {
      if (typeof customer?.name === "string") directory.set(customerKey(customer.name), customer);
    }
  } catch (error) {
    console.error("Could not read customer directory.", error);
  }
  return directory;
}
const customers = loadCustomers();

function setupCustomerLookup(form) {
  byId("saved-customers").replaceChildren(...Array.from(customers.values())
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(customer => new Option(customer.name, customer.name)));
  for (const [name, details] of Object.entries(partyFields)) {
    const input = form.elements[name];
    let matched = customers.has(customerKey(input.value)) ? customerKey(input.value) : "";
    input.oninput = () => {
      const key = customerKey(input.value);
      if (key === matched) return;
      const customer = customers.get(key);
      if (customer || matched) {
        for (const [property, field] of Object.entries(details)) {
          form.elements[field].value = customer?.[property] || "";
        }
      }
      matched = customer ? key : "";
    };
  }
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function money(value) {
  return currency.format(Number(value) || 0);
}

function dateLabel(value) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function getStatus(invoice) {
  if (invoice.payments?.length) return outstandingAmount(invoice) === 0 ? "paid" : "partial";
  if (invoice.status === "paid" || invoice.status === "draft") return invoice.status;
  return "sent";
}

function statusBadge(invoice) {
  const status = getStatus(invoice);
  const labels = { draft: "Quote", sent: "Awaiting", partial: "Partially paid", paid: "Paid" };
  return `<span class="status-badge status-${status}">${labels[status]}</span>`;
}

function roundedMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function invoiceAmounts(invoice) {
  const subtotal = invoice.items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.rate), 0);
  const discountRate = Math.min(100, Math.max(0, Number(invoice.discountRate) || 0));
  const legacyTaxRate = Number(invoice.taxRate) || 0;
  const cgstRate = invoice.cgstRate == null ? legacyTaxRate / 2 : Number(invoice.cgstRate) || 0;
  const sgstRate = invoice.sgstRate == null ? legacyTaxRate / 2 : Number(invoice.sgstRate) || 0;
  const discount = subtotal * discountRate / 100;
  const taxableAmount = subtotal - discount;
  const cgst = roundedMoney(taxableAmount * cgstRate / 100);
  const sgst = roundedMoney(taxableAmount * sgstRate / 100);
  const netAmount = roundedMoney(taxableAmount) + cgst + sgst;
  return {
    subtotal: roundedMoney(subtotal),
    discountRate,
    discount: roundedMoney(discount),
    taxableAmount: roundedMoney(taxableAmount),
    cgstRate,
    cgst,
    sgstRate,
    sgst,
    totalTax: roundedMoney(cgst + sgst),
    netAmount: roundedMoney(netAmount),
    roundAmount: Math.round(netAmount),
  };
}

function invoiceTotal(invoice) {
  const amounts = invoiceAmounts(invoice);
  return invoice.documentType === "challan" ? amounts.subtotal : amounts.roundAmount;
}

function quantitySummary(items) {
  const quantities = new Map();
  items.forEach((item) => {
    const unit = item.unit || "Mtr";
    quantities.set(unit, (quantities.get(unit) || 0) + Number(item.quantity || 0));
  });
  return [...quantities.entries()].map(([unit, quantity]) =>
    `${new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(quantity)} ${unit}`
  ).join(", ");
}

function numberWordsUnderThousand(number) {
  const ones = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const words = [];
  if (number >= 100) {
    words.push(`${ones[Math.floor(number / 100)]} Hundred`);
    number %= 100;
  }
  if (number >= 20) {
    words.push(tens[Math.floor(number / 10)]);
    number %= 10;
  }
  if (number > 0) words.push(ones[number]);
  return words.join(" ");
}

function amountInWords(amount) {
  let number = Math.max(0, Math.round(Number(amount) || 0));
  if (number === 0) return "Zero Rupees Only";
  const groups = [[10000000, "Crore"], [100000, "Lakh"], [1000, "Thousand"], [1, ""]];
  const words = [];
  groups.forEach(([size, label]) => {
    const group = Math.floor(number / size);
    if (group > 0) {
      words.push(`${numberWordsUnderThousand(group)}${label ? ` ${label}` : ""}`);
      number %= size;
    }
  });
  return `${words.join(" ")} Rupees Only`;
}

function getProfile() {
  return JSON.parse(byId("shop-profile").textContent);
}

function renderProfile() {
  const profile = getProfile();
  const name = profile.businessName || "Your studio";
  byId("sidebar-business").textContent = name;
  byId("business-settings").querySelector(".avatar").textContent = name.trim().charAt(0).toUpperCase() || "B";
}

function render() {
  if (!byId("products-page").classList.contains("hidden")) renderWorkspace("products");
  renderDocumentList("invoice");
  renderDocumentList("challan");
}

const salesActionPaths = {
  print: '<path d="M7 8V3h10v5M7 17H4V9h16v8h-3"/><path d="M7 14h10v7H7zM16 11h1"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  payment: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M3 10h18M6 15h4"/>',
};

function salesAction(icon, label, attributes) {
  return `<button type="button" class="sales-action" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}" ${attributes}>
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${salesActionPaths[icon]}</svg>
  </button>`;
}

function paymentDelayDays(date, now = new Date()) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return 0;
  const issued = Date.parse(date + "T00:00:00Z");
  if (!Number.isFinite(issued) || new Date(issued).toISOString().slice(0,10) !== date) return 0;
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now).map(p => [p.type,p.value]));
  const today = Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day));
  return Math.max(0,Math.floor((today-issued)/86400000)-45);
}
function invoiceRow(invoice, type) {
  const id = escapeHtml(invoice.id);
  const paid = getStatus(invoice) === "paid";
  const delay = type === "invoice" && !paid && getStatus(invoice) !== "draft" ? paymentDelayDays(invoice.billDate || invoice.issueDate) : 0;
  return `<tr>
    <td data-label="Order"><span class="invoice-number">${escapeHtml(type === "challan" ? invoice.challanNumber || invoice.number : invoice.number)}</span></td>
    <td data-label="Customer"><div class="customer-cell"><span class="customer-avatar">${escapeHtml((invoice.customer || "?").trim().charAt(0).toUpperCase())}</span><div><div class="customer-name">${escapeHtml(invoice.customer)}</div></div></div></td>
    <td data-label="Date">${dateLabel(type === "challan" ? invoice.challanDate || invoice.issueDate : invoice.billDate || invoice.issueDate)}</td>
    <td data-label="Amount" class="amount-cell">${money(invoiceTotal(invoice))}</td>
    ${type === "invoice" ? `<td data-label="Day">${delay ? `<span class="payment-delay" aria-label="${delay} days overdue">Day ${delay}</span>` : "—"}</td>` : ""}
    <td data-label="Payment">${statusBadge(invoice)}</td>
    <td data-label=""><div class="sales-row-actions">
      ${salesAction("print", `Print ${type} ${invoice.number}`, `data-print-document="${type}" data-document-id="${id}"`)}
      ${salesAction("download", `Download ${type} ${invoice.number} as PDF`, `data-download-${type}="${id}"`)}
      ${type !== "challan" ? salesAction("payment", paid ? `${invoice.number} is paid` : `Record payment for ${invoice.number}`, paid ? "disabled" : `data-mark-paid="${id}"`) : ""}
      <button class="row-action" type="button" data-open-invoice="${escapeHtml(invoice.id)}" aria-label="View order ${escapeHtml(invoice.number)}">···</button>
      ${invoice.documentType !== "challan" ? `<button class="button button-danger button-small" type="button" data-delete-invoice="${escapeHtml(invoice.id)}" aria-label="Delete invoice ${escapeHtml(invoice.number)}">Delete</button>` : ""}
    </div></td>
  </tr>`;
}

function renderDocumentList(type) {
  const element = suffix => byId(type + "-" + suffix);
  const challan = type === "challan";
  const records = invoices.filter(doc => challan
    ? doc.documentType === "challan" || (doc.documentType !== "invoice" && doc.challanNumber)
    : doc.documentType !== "challan");
  const query = element("invoice-search").value.trim().toLowerCase();
  const filter = element("status-filter").value;
  const filtered = records.filter(doc =>
    (filter === "all" || getStatus(doc) === filter) &&
    [doc.number, challan ? doc.challanNumber : doc.billNumber, doc.customer, ...doc.items.flatMap(item => [item.description,item.embroideryDetails])].join(" ").toLowerCase().includes(query)
  ).sort((a,b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  element("all-invoices").innerHTML = filtered.map(doc => invoiceRow(doc,type)).join("");
  element("all-count").textContent = records.length;
  if (!challan) byId("nav-invoice-count").textContent = records.length;
  element("list-empty").classList.toggle("hidden", filtered.length > 0);
  element("list-empty-title").textContent = records.length ? "No matching " + type + "s" : "No " + type + "s yet";
  element("list-empty-copy").textContent = records.length ? "Try a different search or payment filter." : "Create your first " + type + " to get started.";
}

function showToast(message) {
  const toast = byId("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function startDocument(type = "invoice") {
  if (type === "challan") return openInvoiceForm(null, type);
  byId("source-picker").classList.add("hidden");
  byId("invoice-source-dialog").showModal();
}

byId("manual-invoice").addEventListener("click", () => {
  byId("invoice-source-dialog").close();
  openInvoiceForm();
});
document.addEventListener("challan-pdf-imported", event => {
  byId("invoice-source-dialog").close();
  openInvoiceForm(null,"invoice",event.detail);
  showToast("Challan imported. Review the details before saving.");
});
function filterChallanOptions() {
  const form = byId("source-picker");

  const terms = byId("source-search").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const sources = invoices.filter(doc => doc.documentType !== "invoice" && doc.challanNumber);
  const matches = sources.filter(doc => {
    const date = doc.challanDate || doc.issueDate || "";
    const [year, month, day] = date.split("-");
    const searchText = [doc.customer, doc.deliveryName, "challan #" + doc.challanNumber, date,
      dateLabel(date), [day,month,year].join("/"), [day,month,year].join("-"),
      ...doc.items.map(item => item.description)].join(" ").toLowerCase();
    return terms.every(term => searchText.includes(term));
  });
  byId("source-results").replaceChildren(...matches.map(doc => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button button-outline";
    button.textContent = `${doc.deliveryName || doc.customer} · Challan #${doc.challanNumber} · ${dateLabel(doc.challanDate || doc.issueDate)}`;
    button.addEventListener("click", () => {
      byId("invoice-source-dialog").close();
      openInvoiceForm(null, "invoice", doc);
    });
    return button;
  }));
  const empty = byId("source-empty");
  empty.textContent = sources.length ? "No matching challans. Try another search." : "Create a challan first, or choose Manual invoice.";
  empty.classList.toggle("hidden", matches.length > 0);

}
byId("source-search").addEventListener("input", filterChallanOptions);
byId("challan-invoice").addEventListener("click", () => {
  const form = byId("source-picker");
  byId("source-search").value = "";
  form.classList.remove("hidden");
  filterChallanOptions();
  byId("source-search").focus();
});
byId("source-picker").addEventListener("submit", event => event.preventDefault());

function openInvoiceForm(invoiceId = null, requestedType = "invoice", source = null) {
  if (!requireShopProfile()) return;
  activeInvoiceId = invoiceId;
  const form = byId("invoice-form");
  form.reset();
  const invoice = invoiceId ? invoices.find((item) => item.id === invoiceId) : null;
  const type = invoice ? invoice.documentType || "combined" : requestedType;
  form.dataset.documentType = type;
  form.dataset.sourceChallanId = source?.id || invoice?.sourceChallanId || "";
  form.dataset.sourceChallanNumber = source?.challanNumber || invoice?.sourceChallanNumber || "";
  form.dataset.revision = invoice?.revision || 0;
  byId("line-items").innerHTML = "";
  if (invoice) {
    form.elements.customer.value = invoice.customer;
    form.elements.number.value = invoice.number;
    const legacyTaxRate = Number(invoice.taxRate) || 0;
    form.elements.discountRate.value = invoice.discountRate ?? 0;
    form.elements.cgstRate.value = invoice.cgstRate ?? legacyTaxRate / 2;
    form.elements.sgstRate.value = invoice.sgstRate ?? legacyTaxRate / 2;
    form.elements.challanNumber.value = invoice.challanNumber || nextDocumentNumber("challanNumber");
    form.elements.billNumber.value = invoice.billNumber || nextDocumentNumber("billNumber");
    form.elements.challanDate.value = invoice.challanDate || invoice.issueDate;
    form.elements.billDate.value = invoice.billDate || invoice.issueDate;
    form.elements.customerAddress.value = invoice.customerAddress || "";
    form.elements.customerGstin.value = invoice.customerGstin || "";
    form.elements.customerState.value = invoice.customerState || "";
    form.elements.customerCity.value = invoice.customerCity || "";
    form.elements.customerPan.value = invoice.customerPan || "";
    form.elements.deliveryName.value = invoice.deliveryName || "";
    form.elements.deliveryAddress.value = invoice.deliveryAddress || "";
    form.elements.deliveryGstin.value = invoice.deliveryGstin || "";
    form.elements.notes.value = invoice.notes || "";
    form.elements.copyType.value = invoice.copyType || "Original";
    invoice.items.forEach((item) => addLineItem(item.description, item.quantity, item.rate, item.embroideryDetails || "", item));
  } else {
    form.elements.number.value = nextInvoiceNumber();
    const today = new Date().toISOString().slice(0, 10);
    form.elements.challanNumber.value = nextDocumentNumber("challanNumber");
    form.elements.billNumber.value = nextDocumentNumber("billNumber");
    form.elements.challanDate.value = today;
    form.elements.billDate.value = today;
    form.elements.copyType.value = "Original";
    if (source) {
      const name = source.deliveryName || source.customer;
      const party = customers.get(customerKey(name)) || {};
      form.elements.customer.value = name;
      form.elements.customerAddress.value = source.deliveryAddress || source.customerAddress || party.address || "";
      form.elements.customerGstin.value = source.deliveryGstin || source.customerGstin || party.gstin || "";
      form.elements.customerCity.value = source.deliveryCity || party.city || "";
      form.elements.customerState.value = source.deliveryState || party.state || "";
      form.elements.customerPan.value = source.deliveryPan || party.pan || "";
      form.elements.notes.value = source.notes || "";
      source.items.forEach(item => addLineItem(item.description, item.quantity, item.rate, item.embroideryDetails || "", {...item, challanNo:source.challanNumber}));
    } else addLineItem();
  }
  const bill = type !== "challan";
  const delivery = type !== "invoice";
  function showSection(element, visible) {
    element.classList.toggle("hidden", !visible);
    element.querySelectorAll("input, textarea, select").forEach(control => control.disabled = !visible);
  }
  showSection(form.querySelector(".tax-inputs"), bill);
  showSection(form.querySelector(".invoice-total-box"), bill);
  showSection(form.querySelector(".challan-total-box"), !bill);
  showSection(form.querySelector(".bill-party"), bill);
  showSection(form.querySelector(".challan-party"), delivery);
  showSection(form.querySelector(".copy-type-field"), bill);
  for (const prefix of ["bill", "challan"]) {
    for (const suffix of ["Number", "Date"]) {
      showSection(form.elements[prefix + suffix].closest("label"), prefix === "bill" ? bill : delivery);
    }
  }
  form.elements.deliveryName.required = type === "challan";
  form.querySelector(".party-section-heading").classList.toggle("hidden", type !== "combined");
  const label = type === "combined" ? "Order" : type === "invoice" ? "Invoice" : "Challan";
  byId("form-title").textContent = (invoice ? "Edit " : "Create ") + label;
  form.querySelector(".items-heading h3").textContent = label + " items";
  form.querySelector('[value="sent"]').textContent = "Save " + label;
  updateTotals();
  setupCustomerLookup(form);
  byId("invoice-dialog").showModal();
  form.querySelector(".document-form-body").scrollTop = 0;
}

function nextInvoiceNumber() {
  const year = new Date().getFullYear();
  const numbers = invoices.map((invoice) => {
    const match = invoice.number.match(new RegExp(`^ORD-${year}-(\\d+)$`));
    return match ? Number(match[1]) : 0;
  });
  return `ORD-${year}-${String(Math.max(0, ...numbers) + 1).padStart(3, "0")}`;
}

function nextDocumentNumber(field) {
  const maxNumber = invoices.reduce((max, invoice) => {
    const number = Number.parseInt(invoice[field], 10);
    return Number.isFinite(number) ? Math.max(max, number) : max;
  }, 0);
  return String(maxNumber + 1);
}

function addLineItem(description = "", quantity = 1, rate = "", embroideryDetails = "", item = {}) {
  const row = document.createElement("div");
  const includeInvoiceFields = byId("invoice-form").dataset.documentType !== "challan";
  row.className = "line-item";
  row.innerHTML = `<label class="field item-name-field"><span class="field-caption">Product or service</span><input class="item-description" aria-label="Product or service" maxlength="120" placeholder="e.g. 5945 (4 TP CHANDERI)" value="${escapeHtml(description)}" required /></label>
    <input class="item-specifications" aria-label="Item details" maxlength="240" placeholder="Optional details: design, placement, fabric, thread colors" value="${escapeHtml(embroideryDetails)}" />
    <div class="item-document-fields">
      <label>P. Ch. No<input class="item-pch-no" aria-label="P. Ch. No" maxlength="30" value="${escapeHtml(item.pChNo || "")}" /></label>
      ${includeInvoiceFields ? `<label>Ch. No<input class="item-ch-no" aria-label="Challan number for line" maxlength="30" value="${escapeHtml(item.challanNo || "")}" /></label>
      <label>HSN/SAC<input class="item-hsn" aria-label="HSN or SAC code" maxlength="30" value="${escapeHtml(item.hsnSac || "")}" /></label>` : ""}
      <label><span class="field-caption">Qty</span><input class="item-quantity" aria-label="Quantity" type="number" min="0.01" step="0.01" value="${escapeHtml(quantity)}" required /></label>
      <label>Unit<input class="item-unit" aria-label="Unit" maxlength="12" value="${escapeHtml(item.unit || "Mtr")}" /></label>
      <label><span class="field-caption">Rate</span><input class="item-rate" aria-label="Rate in rupees" type="number" min="0" step="0.01" placeholder="0.00" value="${escapeHtml(rate)}" required /></label>
    </div>
    <button class="remove-item" type="button" aria-label="Remove item">×</button>
    `;
  byId("line-items").append(row);
  row.addEventListener("input", updateTotals);
  row.querySelector(".remove-item").addEventListener("click", () => {
    if (byId("line-items").children.length === 1) {
      showToast("An order needs at least one item.");
      return;
    }
    row.remove();
    updateTotals();
  });
}

function updateTotals() {
  const form = byId("invoice-form");
  const amounts = invoiceAmounts({
    items: [...document.querySelectorAll(".line-item")].map((row) => ({
      quantity: Number(row.querySelector(".item-quantity").value) || 0,
      rate: Number(row.querySelector(".item-rate").value) || 0,
    })),
    discountRate: form.elements.discountRate.value,
    cgstRate: form.elements.cgstRate.value,
    sgstRate: form.elements.sgstRate.value,
  });
  byId("challan-total-preview").textContent = money(amounts.subtotal);
  byId("subtotal-preview").textContent = money(amounts.subtotal);
  byId("discount-preview").textContent = money(amounts.discount);
  byId("tax-preview").textContent = money(amounts.totalTax);
  byId("total-preview").textContent = money(amounts.netAmount);
  byId("round-preview").textContent = money(amounts.roundAmount);
}

async function createInvoice(event) {
  event.preventDefault();
  if (!requireShopProfile()) return;
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form).entries());
  const items = [...document.querySelectorAll(".line-item")].map((row) => ({
    description: row.querySelector(".item-description").value.trim(),
    embroideryDetails: row.querySelector(".item-specifications").value.trim(),
    pChNo: row.querySelector(".item-pch-no").value.trim(),
    challanNo: row.querySelector(".item-ch-no")?.value.trim() || "",
    hsnSac: row.querySelector(".item-hsn")?.value.trim() || "",
    quantity: Number(row.querySelector(".item-quantity").value),
    unit: row.querySelector(".item-unit").value.trim() || "Mtr",
    rate: Number(row.querySelector(".item-rate").value),
  }));
  if (!items.length || items.some((item) => !item.description || item.quantity <= 0 || item.rate < 0)) {
    showToast("Add an item description, valid quantity, and price for each order line.");
    return;
  }
  for (const [field, label] of [["number", "Order number"], ["challanNumber", "Challan number"], ["billNumber", "Bill number"]]) {
    if (!data[field]) continue;
    const duplicate = invoices.some((invoice) => invoice.id !== activeInvoiceId &&
      String(invoice[field] || "").toLowerCase() === data[field].trim().toLowerCase());
    if (duplicate) {
      showToast(`${label} is already in use.`);
      form.elements[field].focus();
      return;
    }
  }
  const existingInvoice = invoices.find((item) => item.id === activeInvoiceId);
  const invoice = {
    id: activeInvoiceId || (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`),
    number: data.number.trim(),
    documentType: form.dataset.documentType,
    sourceChallanId: form.dataset.sourceChallanId || undefined,
    sourceChallanNumber: form.dataset.sourceChallanNumber || undefined,
    customer: (data.customer || data.deliveryName).trim(),
    customerAddress: (data.customerAddress || "").trim(),
    customerGstin: (data.customerGstin || "").trim(),
    customerState: (data.customerState || "").trim(),
    customerCity: (data.customerCity || "").trim(),
    customerPan: (data.customerPan || "").trim(),
    deliveryName: (data.deliveryName || "").trim(),
    deliveryAddress: (data.deliveryAddress || "").trim(),
    deliveryGstin: (data.deliveryGstin || "").trim(),
    challanNumber: (data.challanNumber || "").trim(),
    billNumber: (data.billNumber || "").trim(),
    challanDate: data.challanDate,
    billDate: data.billDate,
    discountRate: Math.min(100, Math.max(0, Number(data.discountRate) || 0)),
    cgstRate: Math.min(100, Math.max(0, Number(data.cgstRate) || 0)),
    sgstRate: Math.min(100, Math.max(0, Number(data.sgstRate) || 0)),
    copyType: data.copyType,
    notes: data.notes.trim(),
    payments: existingInvoice?.payments,
    items,
    status: existingInvoice
      ? existingInvoice.status || "sent"
      : event.submitter?.value === "draft" ? "draft" : "sent",
    createdAt: existingInvoice ? existingInvoice.createdAt || new Date().toISOString() : new Date().toISOString(),
  };
  if (!await persistDocument({action:"save",document:invoice,revision:Number(form.dataset.revision)})) return;
  rememberParties(customers, invoice);
  let directorySaved = true;
  try {
    localStorage.setItem(CUSTOMER_KEY, JSON.stringify([...customers.values()]));
  } catch (error) {
    directorySaved = false;
    console.error("Could not save customer directory.", error);
  }
  byId("invoice-dialog").close();
  render();
  if (!directorySaved) {
    showToast("Document saved. Browser storage could not save the customer directory.");
    return;
  }
  showToast(invoice.status === "draft" ? "Order quote saved." : "Order and document details saved.");
}

function invoiceDetailMarkup(invoice) {
  const profile = getProfile();
  const amounts = invoiceAmounts(invoice);
  const includeInvoiceFields = invoice.documentType !== "challan";
  const items = invoice.items.map((item) => `<tr><td data-label="Product / service">${escapeHtml(item.description)}${item.embroideryDetails ? `<div class="item-spec-detail">${escapeHtml(item.embroideryDetails)}</div>` : ""}</td><td data-label="P. Ch. No.">${escapeHtml(item.pChNo || "—")}</td>${includeInvoiceFields ? `<td data-label="Ch. No.">${escapeHtml(item.challanNo || invoice.challanNumber || "—")}</td><td data-label="HSN/SAC">${escapeHtml(item.hsnSac || "—")}</td>` : ""}<td data-label="Qty">${escapeHtml(item.quantity)} ${escapeHtml(item.unit || "Mtr")}</td><td data-label="Rate">${money(item.rate)}</td><td data-label="Amount">${money(item.quantity * item.rate)}</td></tr>`).join("");
  return `
    <div class="detail-overview"><div><div class="detail-customer">${escapeHtml(invoice.customer)}</div><div class="detail-statuses">${statusBadge(invoice)}</div></div><button class="button button-outline detail-edit" type="button" data-edit-order="${escapeHtml(invoice.id)}">Edit order</button></div>
    <div class="detail-meta">
      ${invoice.documentType !== "invoice" ? `<div><span>CHALLAN NO. / DATE</span><strong>${escapeHtml(invoice.challanNumber || "—")} · ${dateLabel(invoice.challanDate || invoice.issueDate)}</strong></div>` : ""}
      ${invoice.documentType !== "challan" ? `<div><span>BILL NO. / DATE</span><strong>${escapeHtml(invoice.billNumber || invoice.number)} · ${dateLabel(invoice.billDate || invoice.issueDate)}</strong></div>` : ""}
      ${invoice.documentType !== "invoice" ? `<div><span>DELIVERY / CHALLAN TO</span><strong>${escapeHtml(invoice.deliveryName || invoice.customer)}</strong></div>` : ""}
      ${invoice.documentType !== "challan" ? `<div><span>CUSTOMER GSTIN / PAN</span><strong>${escapeHtml(invoice.customerGstin || "—")} / ${escapeHtml(invoice.customerPan || "—")}</strong></div>` : ""}
      ${invoice.documentType !== "challan" ? `<div><span>CUSTOMER STATE / CITY</span><strong>${escapeHtml(invoice.customerState || "—")} / ${escapeHtml(invoice.customerCity || "—")}</strong></div>` : ""}
      <div><span>FROM</span><strong>${escapeHtml(profile.businessName || "Your studio")}</strong></div>
      <div><span>STUDIO GSTIN</span><strong>${escapeHtml(profile.businessGstin || "—")}</strong></div>
    </div>
    <div class="detail-table-wrap"><table class="detail-lines"><thead><tr><th>PRODUCT / SERVICE</th><th>P. CH. NO.</th>${includeInvoiceFields ? `<th>CH. NO.</th><th>HSN/SAC</th>` : ""}<th>QTY</th><th>RATE</th><th>AMOUNT</th></tr></thead><tbody>${items}</tbody></table></div>
    <div class="detail-totals">
      ${includeInvoiceFields ? `<div><span>Sub total</span><strong>${money(amounts.subtotal)}</strong></div>
      <div><span>Discount (${amounts.discountRate}%)</span><strong>${money(amounts.discount)}</strong></div>
      <div><span>Taxable amount</span><strong>${money(amounts.taxableAmount)}</strong></div>
      <div><span>CGST (${amounts.cgstRate}%)</span><strong>${money(amounts.cgst)}</strong></div>
      <div><span>SGST (${amounts.sgstRate}%)</span><strong>${money(amounts.sgst)}</strong></div>
      <div><span>Total tax</span><strong>${money(amounts.totalTax)}</strong></div>
      <div><span>Net amount</span><strong>${money(amounts.netAmount)}</strong></div>
      <div class="detail-total"><span>Round amount</span><strong>${money(amounts.roundAmount)}</strong></div>` : `<div class="detail-total"><span>Total</span><strong>${money(amounts.subtotal)}</strong></div>`}
    </div>
    ${invoice.notes ? `<div class="detail-notes"><strong>Remarks</strong><br>${escapeHtml(invoice.notes).replace(/\n/g, "<br>")}</div>` : ""}
    ${invoice.payments?.length ? `<section class="payment-history"><h3>Payment history</h3>${invoice.payments.map(p => `<p><strong>${money(p.amount)}</strong> · ${dateLabel(p.date)} · ${escapeHtml(p.mode)}${p.note ? "<br>" + escapeHtml(p.note) : ""}</p>`).join("")}<p>Outstanding: <strong>${money(outstandingAmount(invoice))}</strong></p></section>` : ""}
    <div class="detail-actions">
      ${invoice.documentType !== "challan" && getStatus(invoice) !== "paid" ? `<button class="button button-soft" type="button" data-mark-paid="${escapeHtml(invoice.id)}">Record payment</button>` : ""}
      ${invoice.documentType !== "invoice" ? `<button class="button button-outline" type="button" data-print-document="challan" data-document-id="${escapeHtml(invoice.id)}">Print delivery challan</button><button class="button button-primary" type="button" data-download-challan="${escapeHtml(invoice.id)}">Download Challan</button>` : ""}
      ${invoice.documentType !== "challan" ? `<button class="button button-soft" type="button" data-share-invoice="${escapeHtml(invoice.id)}">Send bill on WhatsApp</button><button class="button button-primary" type="button" data-print-document="invoice" data-document-id="${escapeHtml(invoice.id)}">Print tax invoice</button><button class="button button-primary" type="button" data-download-invoice="${escapeHtml(invoice.id)}">Download Invoice</button>` : ""}
      <button class="button button-danger" type="button" data-delete-invoice="${escapeHtml(invoice.id)}">Delete</button>
    </div>`;
}

function openInvoice(id) {
  const invoice = invoices.find((item) => item.id === id);
  if (!invoice) return;
  byId("detail-title").textContent = invoice.number;
  byId("invoice-detail").innerHTML = invoiceDetailMarkup(invoice);
  byId("detail-dialog").showModal();
}

function printDocument(id, type) {
  const invoice = invoices.find((item) => item.id === id);
  if (!invoice) return;
  const printWindow = window.open("", "_blank", "width=900,height=900");
  if (!printWindow) {
    showToast("Allow pop-ups to print or save this document.");
    return;
  }
  const profile = getProfile();
  const pages = type === "challan" ? challanPages(invoice, profile) : invoicePages(invoice, profile);
  const sheets = type === "challan" ? pages.concat(pages) : pages;
  const title = type === "challan" ? "Challan " + invoice.challanNumber : "Invoice " + (invoice.billNumber || invoice.number);
  printWindow.document.write(`<!doctype html><html><head><title>${escapeHtml(title)}</title><style>@page{size:A4;margin:0}body{margin:0}img{display:block;width:210mm;height:297mm;break-after:page}img:last-child{break-after:auto}</style></head><body>${sheets.map(src => `<img src="${src}" alt="${escapeHtml(title)}">`).join("")}</body></html>`);
  printWindow.document.close();
  printWindow.focus();
  printWindow.onafterprint = () => printWindow.close();
  setTimeout(() => printWindow.print(), 250);
}

function printDate(value) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-GB");
}

async function deleteInvoice(id) {
  const invoice = invoices.find((item) => item.id === id);
  if (!invoice || !window.confirm(`Delete invoice ${invoice.number}? This cannot be undone.`)) return;
  if (!await persistDocument({action:"delete",id,revision:invoice.revision})) return;
  byId("detail-dialog").close();
  render();
  showToast("Order deleted.");
}

function outstandingAmount(invoice) {
  const received = (invoice.payments || []).reduce((sum, payment) => sum + Math.round(payment.amount * 100), 0);
  return Math.max(0, Math.round(invoiceTotal(invoice) * 100) - received) / 100;
}

function openPaymentForm(id) {
  const invoice = invoices.find(item => item.id === id);
  if (!invoice || getStatus(invoice) === "paid") return;
  const due = outstandingAmount(invoice);
  if (!due) { showToast("This bill has no outstanding balance."); return; }
  const form = byId("payment-form");
  form.reset();
  form.dataset.billId = id;
  form.dataset.revision = invoice.revision;
  const now = new Date();
  form.elements.date.value = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0,10);
  form.elements.due.value = due.toFixed(2);
  form.elements.settlement.max = due.toFixed(2);
  form.elements.settlement.value = "";
  byId("payment-bill").textContent = invoice.customer + " · " + (invoice.billNumber || invoice.challanNumber || invoice.number);
  updatePaymentBalance();
  byId("payment-dialog").showModal();
}

function updatePaymentBalance() {
  const fields = byId("payment-form").elements;
  const remaining = Number(fields.due.value) - Number(fields.settlement.value || fields.due.value);
  byId("payment-balance").textContent = remaining < 0 ? "Settlement exceeds the outstanding balance." : "Balance after payment: " + money(remaining);
}

byId("payment-form").elements.settlement.addEventListener("input", updatePaymentBalance);
byId("payment-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const invoice = invoices.find(item => item.id === form.dataset.billId);
  if (!invoice || !byId("payment-dialog").open || getStatus(invoice) === "paid") return;
  const due = outstandingAmount(invoice);
  const amount = form.elements.settlement.value === "" ? due : form.elements.settlement.valueAsNumber;
  if (!form.reportValidity() || !Number.isFinite(amount) || amount <= 0 || amount > due) return;
  const updated = {...invoice, payments:[...(invoice.payments || []), {date:form.elements.date.value, mode:form.elements.mode.value, due, amount, note:form.elements.note.value.trim()}]};
  if (!await persistDocument({action:"save", document:updated, revision:Number(form.dataset.revision)})) return;
  byId("payment-dialog").close();
  render();
  if (byId("detail-dialog").open) byId("invoice-detail").innerHTML = invoiceDetailMarkup(updated);
  showToast("Payment recorded.");
});

function ledgerEntries(page) {
  return JSON.parse(localStorage.getItem(storagePrefix + "stitchworks." + page) || "[]");
}

function renderRecordPanel(container, {title, summary, columns, rows, icon, heading, hint, action}) {
  const header = `<header class="records-heading"><h2>${title}</h2><span>${escapeHtml(summary)}</span></header>`;
  if (!rows.length) {
    container.innerHTML = header + `<section class="records-empty"><span class="records-icon" aria-hidden="true">${icon}</span><h3>${heading}</h3><p>${hint}</p><button type="button" class="button button-outline">${action.label}</button></section>`;
    container.querySelector("button").addEventListener("click", action.run);
    return;
  }
  container.innerHTML = header + `<table class="records-list"><thead><tr>${columns.map(label => `<th scope="col">${label}</th>`).join("")}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(value => `<td>${escapeHtml(value)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

function reportHeader(title, attributes, backLabel) {
  return `<header class="report-view-header"><button type="button" class="button button-outline" ${attributes}><span aria-hidden="true">←</span> ${escapeHtml(backLabel)}</button><h2>${escapeHtml(title)}</h2></header>`;
}

function renderSummaryReport(type) {
  const config = {
    sales:{heading:"Party name",empty:"No sales bills yet."},
    purchases:{heading:"Product name",empty:"No purchase bills yet."},
    expenses:{heading:"Description",empty:"No expenses yet."}
  }[type];
  const records = type === "sales"
    ? invoices.filter(doc => doc.documentType !== "challan" && getStatus(doc) !== "draft")
      .map(bill => ({name:bill.customer,amount:invoiceTotal(bill)}))
    : ledgerEntries(type).map(row => ({name:type === "purchases" ? row.product || row.name : row.name,amount:row.amount}));
  const totals = new Map();
  for (const bill of records) {
    const name = bill.name?.trim() || "Unnamed";
    const key = customerKey(name);
    const entry = totals.get(key) || {name, cents:0};
    entry.cents += Math.round(Number(bill.amount) * 100);
    totals.set(key, entry);
  }
  const rows = [...totals.values()].sort((a,b) => a.name.localeCompare(b.name));
  byId("reports-records").innerHTML = reportHeader({sales:"Sales bills",purchases:"Purchase bills",expenses:"Expenses"}[type], "data-report-back", "Back to reports") +
    (rows.length ? '<table class="records-list"><thead><tr><th scope="col">' + config.heading + '</th><th scope="col">Total amount</th></tr></thead><tbody>' +
      rows.map(row => `<tr><td>${type === "sales" ? `<button type="button" class="report-party-link" data-report-party="${escapeHtml(customerKey(row.name))}">${escapeHtml(row.name)}</button>` : `<button type="button" class="report-party-link" data-ledger-type="${type}" data-ledger-name="${escapeHtml(customerKey(row.name))}">${escapeHtml(row.name)}</button>`}</td><td>${money(row.cents / 100)}</td></tr>`).join("") + '</tbody></table>' :
      '<p>' + config.empty + '</p>');
}

function renderPartyInvoices(key) {
  const bills = invoices.filter(doc => doc.documentType !== "challan" && getStatus(doc) !== "draft" && customerKey(doc.customer?.trim() || "Unnamed") === key);
  const name = bills[0]?.customer?.trim() || "Party";
  byId("reports-records").innerHTML = reportHeader(name, 'data-report-type="sales"', "Back to parties") +
    (bills.map(bill => `<section class="report-invoice">
      <h3>Invoice ${escapeHtml(bill.billNumber || bill.number)}</h3>
      <p class="report-invoice-date">Date: ${escapeHtml(dateLabel(bill.billDate || bill.issueDate))}</p>
      <table class="records-list"><thead><tr><th scope="col">Product</th><th scope="col">Amount</th></tr></thead><tbody>
      ${bill.items.map(item => `<tr><td>${escapeHtml(item.description || "—")}</td><td>${money(Number(item.quantity) * Number(item.rate))}</td></tr>`).join("")}
      </tbody></table><p class="report-invoice-total">Invoice total (after discount and taxes): <strong>${money(invoiceTotal(bill))}</strong></p>
    </section>`).join("") || '<p>No invoices for this party.</p>');
}

function renderLedgerReportDetails(type, key) {
  if (!["purchases","expenses"].includes(type)) return;
  const nameOf = row => (type === "purchases" ? row.product || row.name : row.name)?.trim() || "Unnamed";
  const entries = ledgerEntries(type).filter(row => customerKey(nameOf(row)) === key)
    .sort((a,b) => String(b.date || "").localeCompare(String(a.date || "")));
  const heading = entries.length ? nameOf(entries[0]) : (type === "purchases" ? "Purchase bills" : "Expenses");
  byId("reports-records").innerHTML =
    reportHeader(heading, `data-report-type="${type}"`, type === "purchases" ? "Back to purchase bills" : "Back to expenses") +
    (entries.length ? '<table class="records-list"><thead><tr><th scope="col">Date</th><th scope="col">Amount</th></tr></thead><tbody>' +
      entries.map(row => `<tr><td>${escapeHtml(dateLabel(row.date))}</td><td>${money(Number(row.amount))}</td></tr>`).join("") +
      '</tbody></table>' : '<p>No entries found.</p>');
}

byId("reports-records").addEventListener("click", event => {
  const entry = event.target.closest("[data-ledger-type]");
  if (entry) renderLedgerReportDetails(entry.dataset.ledgerType, entry.dataset.ledgerName);
  const party = event.target.closest("[data-report-party]");
  if (party) renderPartyInvoices(party.dataset.reportParty);
  const report = event.target.closest("[data-report-type]");
  if (report) renderSummaryReport(report.dataset.reportType);
  if (event.target.closest("[data-report-back]")) renderWorkspace("reports");
});

function renderWorkspace(page) {
  const container = byId(page + "-records");
  if (!container) return;
  let rows;
  if (page === "parties") {
    const search = byId("party-search").value.trim().toLowerCase();
    rows = [...customers.values()]
      .filter(p => [p.name,p.address,p.city,p.state,p.gstin,p.pan].filter(Boolean).join(" ").toLowerCase().includes(search))
      .map(p => [p.name, [p.address,p.city,p.state,p.gstin,p.pan].filter(Boolean).join(" · ")]);
  } else if (page === "purchases") {
    const records = ledgerEntries(page).slice().reverse();
    return renderRecordPanel(container, {
      title:"Purchase bills", summary:records.length + " purchase bills",
      columns:["Date","Product","Item code","Qty","Unit","Rate","Discount","Amount"],
      rows:records.map(row => [dateLabel(row.date),row.product || "—",row.itemCode || "—",row.quantity ?? "—",row.unit || "—",row.rate == null ? "—" : money(row.rate),row.discount == null ? "—" : row.discount + "%",money(row.amount)]),
      icon:"₹",heading:"No purchase bills yet.",hint:"Add a purchase bill above.",
      action:{label:"Add purchase bill",run:() => document.querySelector('[data-entry="purchases"]').elements.product.focus()}
    });
  } else if (page === "products") {
    const products = new Map();
    const items = invoices.flatMap(doc => doc.items);
    items.push(...ledgerEntries("purchases").filter(row => row.product).map(row => ({
      description:row.product, itemCode:row.itemCode, rate:row.rate, unit:row.unit
    })));
    for (const item of items) {
      const name = (item.description || "").trim();
      if (!name) continue;
      const code = String(item.itemCode || item.productCode || item.code || "").trim();
      const rate = item.rate === undefined || item.rate === null || item.rate === "" ? null : Number(item.rate);
      const unit = item.unit || "Mtr";
      const key = JSON.stringify([name.toLowerCase(),code.toLowerCase(),rate,unit.toLowerCase()]);
      products.set(key,[name,code || "—",rate !== null && Number.isFinite(rate) ? money(rate) : "—",unit]);
    }
    return renderRecordPanel(container, {
      title: "Product catalog", summary: products.size + (products.size === 1 ? " product" : " products"),
      columns: ["Product name", "Code", "Rate", "Unit"], rows: [...products.values()].sort(([a],[b]) => a.localeCompare(b)),
      icon: "◇", heading: "No products yet", hint: "Save an invoice, challan or purchase bill with a product to add it to your catalog.",
      action: {label: "Create Invoice", run: () => startDocument()}
    });
  } else if (page === "expenses") {
    const entries = ledgerEntries(page).reverse().sort((a,b) => b.date.localeCompare(a.date));
    return renderRecordPanel(container, {
      title: "Expense history", summary: "Total " + money(entries.reduce((sum,row) => sum + Number(row.amount), 0)),
      columns: ["Description", "Date", "Amount"], rows: entries.map(row => [row.name, dateLabel(row.date), money(row.amount)]),
      icon: "₹", heading: "No expenses recorded", hint: "Enter a description, date and amount to record your first expense.",
      action: {label: "Enter first expense", run: () => document.querySelector('[data-entry="expenses"]').elements.name.focus()}
    });
  } else if (page === "reports") {
    const sales = invoices.filter(doc => doc.documentType !== "challan" && getStatus(doc) !== "draft");
    const sum = key => ledgerEntries(key).reduce((total,row) => total + Number(row.amount), 0);
    rows = [["Sales bills", money(sales.reduce((total,doc) => total + invoiceTotal(doc),0))],
      ["Purchase bills",money(sum("purchases"))],["Expenses",money(sum("expenses"))]];
  } else {
    rows = ledgerEntries(page).reverse().map(row => [[row.name,row.number].filter(Boolean).join(" · "),dateLabel(row.date) + " · " + money(row.amount)]);
  }
  const empty = {parties:byId("party-search").value.trim() ? "No matching parties found." : "No parties saved yet.",purchases:"No purchase bills yet."};
  if (page === "reports") {
    container.innerHTML = rows.map(([name,detail], index) => `<button type="button" class="report-sales-link" data-report-type="${["sales","purchases","expenses"][index]}"><strong>${escapeHtml(name)}</strong><span>${escapeHtml(detail)}</span></button>`
      ).join("");
    return;
  }
  container.innerHTML = rows.length ? rows.map(([name,detail]) => `<div><strong>${escapeHtml(name)}</strong><span>${escapeHtml(detail)}</span></div>`).join("") : `<p>${empty[page]}</p>`;
}

byId("party-search").addEventListener("input", () => renderWorkspace("parties"));

function switchPage(page) {
  if (page === "invoices" || page === "challans") refreshInvoices();
  byId("create-invoice-top").parentElement.classList.toggle("hidden", page === "challans");
  const selected = document.querySelector('.nav-link[data-page="' + page + '"]');
  if (!selected) return;
  document.querySelectorAll(".main-content > .page-section").forEach(section => section.classList.toggle("hidden", section.id !== page + "-page"));
  byId("workspace-topbar").classList.toggle("hidden", page === "overview");
  byId("page-title").textContent = selected.dataset.title;
  document.querySelectorAll(".nav-link").forEach(button => {
    button.classList.toggle("active", button === selected);
    if (button === selected) button.setAttribute("aria-current","page");
    else button.removeAttribute("aria-current");
  });
  renderWorkspace(page);
}

function purchaseAmount(fields) {
  const quantity = Number(fields.quantity);
  const rate = Number(fields.rate);
  const discount = Number(fields.discount);
  if (!fields.quantity || !fields.rate || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(rate) || rate < 0 || !Number.isFinite(discount) || discount < 0 || discount > 100) return null;
  const gross = Math.round(quantity * rate * 100);
  if (!Number.isSafeInteger(gross)) return null;
  return Math.round(gross * (100-discount)/100)/100;
}

document.querySelectorAll("[data-entry]").forEach(form => {
  const page = form.dataset.entry;
  if (page === "purchases") {
    const updatePurchase = () => {
      const values = Object.fromEntries(new FormData(form));
      const amount = purchaseAmount(values);
      form.elements.discount.setCustomValidity(Number(values.discount) > 100 ? "Discount must be between 0 and 100." : "");
      form.elements.quantity.setCustomValidity(Number(values.quantity) <= 0 ? "Enter a quantity greater than zero." : "");
      form.elements.amount.value = amount === null ? "" : amount.toFixed(2);
    };
    for (const name of ["quantity","rate","discount"]) form.elements[name].addEventListener("input", updatePurchase);
    form.addEventListener("reset", () => {
      form.elements.discount.setCustomValidity("");
      form.elements.quantity.setCustomValidity("");
    });
  }
  if (page === "parties") {
    form.elements.name.addEventListener("input", () => {
      const party = customers.get(customerKey(form.elements.name.value));
      for (const key of ["address","gstin","pan","state","city"]) form.elements[key].value = party?.[key] || "";
    });
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    const row = Object.fromEntries([...new FormData(form)].map(([k,v]) => [k,v.trim()]));
    if (page !== "purchases" && !row.name) return;
    if (page === "purchases") {
      const amount = purchaseAmount(row);
      if (amount === null || !row.product || !row.itemCode || !row.unit) {
        showToast("Check the product, quantity, rate and discount."); return;
      }
      row.amount = amount;
      row.quantity = Number(row.quantity);
      row.rate = Number(row.rate);
      row.discount = Number(row.discount);
    }
    try {
      if (page === "parties") {
        const key = customerKey(row.name);
        const updated = new Map(customers).set(key,row);
        localStorage.setItem(CUSTOMER_KEY, JSON.stringify([...updated.values()]));
        customers.set(key,row);
      } else {
        localStorage.setItem(storagePrefix + "stitchworks."+page, JSON.stringify([...ledgerEntries(page), row]));
      }
    } catch {
      showToast("Could not save. Check your browser storage.");
      return;
    }
    form.reset();
    renderWorkspace(page);
  });
});

function openSettings() {
  const profile = getProfile();
  const form = byId("settings-form");
  [...form.elements].forEach((field) => {
    if (field.name in profile) field.value = profile[field.name];
  });
  byId("settings-dialog").showModal();
}

function hasRequiredBusinessDetails(profile) {
  return Array.from(byId("settings-form").querySelectorAll("[required]"))
    .every(({ name }) => typeof profile?.[name] === "string" && profile[name].trim());
}

function requireShopProfile() {
  if (hasRequiredBusinessDetails(getProfile())) return true;
  location.assign("/profile");
  return false;
}

document.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", () => byId(button.dataset.close).close()));
byId("create-invoice-top").addEventListener("click", () => startDocument());
document.querySelectorAll("[data-create-document]").forEach(button => button.addEventListener("click", () => startDocument(button.dataset.createDocument)));
byId("invoice-form").addEventListener("submit", createInvoice);
byId("copy-bill-party").addEventListener("click", () => {
  const form = byId("invoice-form");
  form.elements.deliveryName.value = form.elements.customer.value;
  form.elements.deliveryAddress.value = form.elements.customerAddress.value;
  form.elements.deliveryGstin.value = form.elements.customerGstin.value;
  showToast("Bill customer details copied to the challan.");
});
byId("add-item").addEventListener("click", () => addLineItem());
["discountRate", "cgstRate", "sgstRate"].forEach((name) => {
  byId("invoice-form").elements[name].addEventListener("input", updateTotals);
});
for (const type of ["invoice","challan"]) {
  byId(type + "-invoice-search").addEventListener("input", () => renderDocumentList(type));
  byId(type + "-status-filter").addEventListener("change", () => renderDocumentList(type));
}
document.querySelectorAll("[data-workspace-shortcut]").forEach(button => button.addEventListener("click", () => switchPage(button.dataset.workspaceShortcut)));
document.querySelectorAll(".nav-link").forEach((button) => button.addEventListener("click", () => switchPage(button.dataset.page)));
byId("business-settings").addEventListener("click", openSettings);
document.addEventListener("click", (event) => {
  const openButton = event.target.closest("[data-open-invoice]");
  const paidButton = event.target.closest("[data-mark-paid]");
  const printButton = event.target.closest("[data-print-document]");
  const shareButton = event.target.closest("[data-share-invoice]");
  const deleteButton = event.target.closest("[data-delete-invoice]");
  const editButton = event.target.closest("[data-edit-order]");
  if (openButton) openInvoice(openButton.dataset.openInvoice);
  if (paidButton) openPaymentForm(paidButton.dataset.markPaid);
  const invoiceDownload = event.target.closest("[data-download-invoice]");
  if (invoiceDownload) {
    const invoice = invoices.find(item => item.id === invoiceDownload.dataset.downloadInvoice);
    if (invoice) downloadPdf(invoicePages(invoice, getProfile()), 1, "Invoice", invoice.billNumber || invoice.number);
  }
  if (shareButton) {
    const invoice = invoices.find(item => item.id === shareButton.dataset.shareInvoice);
    if (invoice) sharePdf(invoicePages(invoice, getProfile()), 1, "Invoice", invoice.billNumber || invoice.number, invoice.customer);
  }
  const downloadButton = event.target.closest("[data-download-challan]");
  if (downloadButton) {
    const invoice = invoices.find(item => item.id === downloadButton.dataset.downloadChallan);
    if (invoice) downloadPdf(challanPages(invoice, getProfile()), 2, "Challan", invoice.challanNumber || invoice.number);
  }
  if (printButton) printDocument(printButton.dataset.documentId, printButton.dataset.printDocument);
  if (deleteButton) deleteInvoice(deleteButton.dataset.deleteInvoice);
  if (editButton) {
    const id = editButton.dataset.editOrder;
    byId("detail-dialog").close();
    openInvoiceForm(id);
  }
});
byId("today-label").textContent = new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
renderProfile();
render();
if (!hasRequiredBusinessDetails(getProfile())) location.assign("/profile");

importBrowserBills();
window.addEventListener("focus", refreshInvoices);
setInterval(() => {
  if (!document.hidden && !document.querySelector("dialog[open]")) refreshInvoices();
}, 30000);
