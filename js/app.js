const STORAGE_KEY = "billora.invoices.v1";
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const byId = (id) => document.getElementById(id);
const productionStages = ["new", "in-progress", "ready", "completed"];
const productionLabels = { new: "New order", "in-progress": "In production", ready: "Ready for pickup", completed: "Completed" };
let invoices = loadInvoices();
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

function saveInvoices() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(invoices));
  } catch (error) {
    console.error("Could not save invoices.", error);
    showToast("Couldn't save changes. Check your browser storage.");
    return false;
  }
  return true;
}

const CUSTOMER_KEY = "billora.customers.v1";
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
  if (invoice.status === "paid" || invoice.status === "draft") return invoice.status;
  return "sent";
}

function statusBadge(invoice) {
  const status = getStatus(invoice);
  const labels = { draft: "Quote", sent: "Awaiting", paid: "Paid" };
  return `<span class="status-badge status-${status}">${labels[status]}</span>`;
}

function getProductionStatus(invoice) {
  return productionStages.includes(invoice.productionStatus) ? invoice.productionStatus : "new";
}

function productionBadge(invoice) {
  const status = getProductionStatus(invoice);
  return `<span class="production-badge production-${status}">${productionLabels[status]}</span>`;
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
  return invoiceAmounts(invoice).roundAmount;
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
  renderOverview();
  renderInvoiceList();
  byId("nav-invoice-count").textContent = invoices.length;
  byId("all-count").textContent = invoices.length;
}

function renderOverview() {
  const invoiced = invoices.reduce((sum, invoice) => sum + invoiceTotal(invoice), 0);
  const paidInvoices = invoices.filter((invoice) => getStatus(invoice) === "paid");
  const pendingInvoices = invoices.filter((invoice) => getStatus(invoice) === "sent");
  byId("stat-invoiced").textContent = money(invoiced);
  byId("stat-paid").textContent = money(paidInvoices.reduce((sum, invoice) => sum + invoiceTotal(invoice), 0));
  byId("stat-pending").textContent = money(pendingInvoices.reduce((sum, invoice) => sum + invoiceTotal(invoice), 0));
  byId("stat-count").textContent = invoices.filter((invoice) => getProductionStatus(invoice) !== "completed").length;
  byId("paid-count").textContent = paidInvoices.length;
  byId("pending-count").textContent = pendingInvoices.length;

  const recent = [...invoices].sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")).slice(0, 5);
  byId("recent-empty").classList.toggle("hidden", recent.length > 0);
  byId("recent-invoices").innerHTML = recent.map(invoiceRow).join("");
}

function invoiceRow(invoice) {
  return `<tr>
    <td data-label="Order"><span class="invoice-number">${escapeHtml(invoice.number)}</span></td>
    <td data-label="Customer"><div class="customer-cell"><span class="customer-avatar">${escapeHtml((invoice.customer || "?").trim().charAt(0).toUpperCase())}</span><div><div class="customer-name">${escapeHtml(invoice.customer)}</div></div></div></td>
    <td data-label="Date">${dateLabel(invoice.documentType === "challan" ? invoice.challanDate || invoice.issueDate : invoice.billDate || invoice.issueDate)}</td>
    <td data-label="Amount" class="amount-cell">${money(invoiceTotal(invoice))}</td>
    <td data-label="Production">${productionBadge(invoice)}</td>
    <td data-label="Payment">${statusBadge(invoice)}</td>
    <td data-label=""><button class="row-action" type="button" data-open-invoice="${escapeHtml(invoice.id)}" aria-label="View order ${escapeHtml(invoice.number)}">···</button>
      ${invoice.documentType !== "challan" ? `<button class="button button-danger button-small" type="button" data-delete-invoice="${escapeHtml(invoice.id)}" aria-label="Delete invoice ${escapeHtml(invoice.number)}">Delete</button>` : ""}
    </td>
  </tr>`;
}

function renderInvoiceList() {
  const query = byId("invoice-search").value.trim().toLowerCase();
  const filter = byId("status-filter").value;
  const productionFilter = byId("production-filter").value;
  const filtered = [...invoices]
    .filter((invoice) => [invoice.number, invoice.customer, ...invoice.items.flatMap((item) => [item.description, item.embroideryDetails || ""])].join(" ").toLowerCase().includes(query))
    .filter((invoice) => filter === "all" || getStatus(invoice) === filter)
    .filter((invoice) => productionFilter === "all" || getProductionStatus(invoice) === productionFilter)
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  byId("all-invoices").innerHTML = filtered.map(invoiceRow).join("");
  const empty = filtered.length === 0;
  byId("list-empty").classList.toggle("hidden", !empty);
  byId("list-empty-create").parentElement.classList.toggle("hidden", invoices.length > 0);
  byId("list-empty-title").textContent = invoices.length === 0 ? "No orders yet" : "No matching orders";
  byId("list-empty-copy").textContent = invoices.length === 0
    ? "Add a customer, garment, and embroidery details to get started."
    : "Try a different search or production/payment filter.";
}

function showToast(message) {
  const toast = byId("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function openInvoiceForm(invoiceId = null, requestedType = "invoice") {
  if (!requireShopProfile()) return;
  activeInvoiceId = invoiceId;
  const form = byId("invoice-form");
  form.reset();
  const invoice = invoiceId ? invoices.find((item) => item.id === invoiceId) : null;
  const type = invoice ? invoice.documentType || "combined" : requestedType;
  form.dataset.documentType = type;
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
    form.elements.productionStatus.value = getProductionStatus(invoice);
    form.elements.copyType.value = invoice.copyType || "Original";
    invoice.items.forEach((item) => addLineItem(item.description, item.quantity, item.rate, item.embroideryDetails || "", item));
  } else {
    form.elements.number.value = nextInvoiceNumber();
    const today = new Date().toISOString().slice(0, 10);
    form.elements.challanNumber.value = nextDocumentNumber("challanNumber");
    form.elements.billNumber.value = nextDocumentNumber("billNumber");
    form.elements.challanDate.value = today;
    form.elements.billDate.value = today;
    form.elements.productionStatus.value = "new";
    form.elements.copyType.value = "Original";
    addLineItem();
  }
  const bill = type !== "challan";
  const delivery = type !== "invoice";
  function showSection(element, visible) {
    element.classList.toggle("hidden", !visible);
    element.querySelectorAll("input, textarea, select").forEach(control => control.disabled = !visible);
  }
  showSection(form.querySelector(".bill-party"), bill);
  showSection(form.querySelector(".challan-party"), delivery);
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
  byId("subtotal-preview").textContent = money(amounts.subtotal);
  byId("discount-preview").textContent = money(amounts.discount);
  byId("tax-preview").textContent = money(amounts.totalTax);
  byId("total-preview").textContent = money(amounts.netAmount);
  byId("round-preview").textContent = money(amounts.roundAmount);
}

function createInvoice(event) {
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
    productionStatus: data.productionStatus,
    items,
    status: existingInvoice
      ? existingInvoice.status || "sent"
      : event.submitter?.value === "draft" ? "draft" : "sent",
    createdAt: existingInvoice ? existingInvoice.createdAt || new Date().toISOString() : new Date().toISOString(),
  };
  const existingIndex = invoices.findIndex((item) => item.id === invoice.id);
  if (existingIndex >= 0) invoices[existingIndex] = invoice;
  else invoices.push(invoice);
  if (!saveInvoices()) return;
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
  const items = invoice.items.map((item) => `<tr><td data-label="Product / service">${escapeHtml(item.description)}${item.embroideryDetails ? `<div class="item-spec-detail">${escapeHtml(item.embroideryDetails)}</div>` : ""}</td><td data-label="P. Ch. No.">${escapeHtml(item.pChNo || "—")}</td>${includeInvoiceFields ? `<td data-label="Ch. No.">${escapeHtml(item.challanNo || invoice.challanNumber || "—")}</td><td data-label="HSN/SAC">${escapeHtml(item.hsnSac || "—")}</td>` : ""}<td data-label="Qty">${item.quantity} ${escapeHtml(item.unit || "Mtr")}</td><td data-label="Rate">${money(item.rate)}</td><td data-label="Amount">${money(item.quantity * item.rate)}</td></tr>`).join("");
  return `
    <div class="detail-overview"><div><div class="detail-customer">${escapeHtml(invoice.customer)}</div><div class="detail-statuses">${productionBadge(invoice)}${statusBadge(invoice)}</div></div><button class="button button-outline detail-edit" type="button" data-edit-order="${escapeHtml(invoice.id)}">Edit order</button></div>
    <div class="detail-meta">
      ${invoice.documentType !== "invoice" ? `<div><span>CHALLAN NO. / DATE</span><strong>${escapeHtml(invoice.challanNumber || "—")} · ${dateLabel(invoice.challanDate || invoice.issueDate)}</strong></div>` : ""}
      ${invoice.documentType !== "challan" ? `<div><span>BILL NO. / DATE</span><strong>${escapeHtml(invoice.billNumber || invoice.number)} · ${dateLabel(invoice.billDate || invoice.issueDate)}</strong></div>` : ""}
      ${invoice.documentType !== "invoice" ? `<div><span>DELIVERY / CHALLAN TO</span><strong>${escapeHtml(invoice.deliveryName || invoice.customer)}</strong></div>` : ""}
      ${invoice.documentType !== "challan" ? `<div><span>CUSTOMER GSTIN / PAN</span><strong>${escapeHtml(invoice.customerGstin || "—")} / ${escapeHtml(invoice.customerPan || "—")}</strong></div>` : ""}
      ${invoice.documentType !== "challan" ? `<div><span>CUSTOMER STATE / CITY</span><strong>${escapeHtml(invoice.customerState || "—")} / ${escapeHtml(invoice.customerCity || "—")}</strong></div>` : ""}
      <div><span>PRODUCTION STAGE</span><select class="production-select" data-production-status="${escapeHtml(invoice.id)}">${productionStages.map((stage) => `<option value="${stage}"${getProductionStatus(invoice) === stage ? " selected" : ""}>${productionLabels[stage]}</option>`).join("")}</select></div>
      <div><span>FROM</span><strong>${escapeHtml(profile.businessName || "Your studio")}</strong></div>
      <div><span>STUDIO GSTIN</span><strong>${escapeHtml(profile.businessGstin || "—")}</strong></div>
    </div>
    <div class="detail-table-wrap"><table class="detail-lines"><thead><tr><th>PRODUCT / SERVICE</th><th>P. CH. NO.</th>${includeInvoiceFields ? `<th>CH. NO.</th><th>HSN/SAC</th>` : ""}<th>QTY</th><th>RATE</th><th>AMOUNT</th></tr></thead><tbody>${items}</tbody></table></div>
    <div class="detail-totals">
      <div><span>Sub total</span><strong>${money(amounts.subtotal)}</strong></div>
      <div><span>Discount (${amounts.discountRate}%)</span><strong>${money(amounts.discount)}</strong></div>
      <div><span>Taxable amount</span><strong>${money(amounts.taxableAmount)}</strong></div>
      <div><span>CGST (${amounts.cgstRate}%)</span><strong>${money(amounts.cgst)}</strong></div>
      <div><span>SGST (${amounts.sgstRate}%)</span><strong>${money(amounts.sgst)}</strong></div>
      <div><span>Total tax</span><strong>${money(amounts.totalTax)}</strong></div>
      <div><span>Net amount</span><strong>${money(amounts.netAmount)}</strong></div>
      <div class="detail-total"><span>Round amount</span><strong>${money(amounts.roundAmount)}</strong></div>
    </div>
    ${invoice.notes ? `<div class="detail-notes"><strong>Remarks</strong><br>${escapeHtml(invoice.notes).replace(/\n/g, "<br>")}</div>` : ""}
    <div class="detail-actions">
      ${getStatus(invoice) !== "paid" ? `<button class="button button-soft" type="button" data-mark-paid="${escapeHtml(invoice.id)}">✓ Mark bill paid</button>` : ""}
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

function deleteInvoice(id) {
  const invoice = invoices.find((item) => item.id === id);
  if (!invoice || !window.confirm(`Delete invoice ${invoice.number}? This cannot be undone.`)) return;
  const previous = invoices;
  invoices = invoices.filter((item) => item.id !== id);
  if (!saveInvoices()) {
    invoices = previous;
    return;
  }
  byId("detail-dialog").close();
  render();
  showToast("Order deleted.");
}

function markInvoicePaid(id) {
  const invoice = invoices.find((item) => item.id === id);
  if (!invoice) return;
  const previousStatus = invoice.status;
  invoice.status = "paid";
  if (!saveInvoices()) {
    invoice.status = previousStatus;
    return;
  }
  render();
  openInvoice(id);
  showToast("Order bill marked as paid.");
}

function updateProductionStatus(id, status) {
  const invoice = invoices.find((item) => item.id === id);
  if (!invoice || !productionStages.includes(status)) return;
  const previousStatus = invoice.productionStatus;
  invoice.productionStatus = status;
  if (!saveInvoices()) {
    invoice.productionStatus = previousStatus;
    return;
  }
  render();
  byId("invoice-detail").innerHTML = invoiceDetailMarkup(invoice);
  showToast(`Production updated: ${productionLabels[status]}.`);
}

function switchPage(page) {
  const overview = page === "overview";
  byId("overview-page").classList.toggle("hidden", !overview);
  byId("invoices-page").classList.toggle("hidden", overview);
  byId("page-title").textContent = overview ? "Overview" : "Orders";
  document.querySelectorAll(".nav-link").forEach((button) => button.classList.toggle("active", button.dataset.page === page));
}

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
["create-invoice", "create-invoice-top", "create-invoice-list", "empty-create", "list-empty-create"].forEach((id) => byId(id).addEventListener("click", () => openInvoiceForm()));
document.querySelectorAll("[data-create-challan]").forEach(button => button.addEventListener("click", () => openInvoiceForm(null, "challan")));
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
byId("invoice-search").addEventListener("input", renderInvoiceList);
byId("status-filter").addEventListener("change", renderInvoiceList);
byId("production-filter").addEventListener("change", renderInvoiceList);
byId("view-all").addEventListener("click", () => switchPage("invoices"));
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
  if (paidButton) markInvoicePaid(paidButton.dataset.markPaid);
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
document.addEventListener("change", (event) => {
  const productionSelect = event.target.closest("[data-production-status]");
  if (productionSelect) updateProductionStatus(productionSelect.dataset.productionStatus, productionSelect.value);
});
byId("today-label").textContent = new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
renderProfile();
render();
if (!hasRequiredBusinessDetails(getProfile())) location.assign("/profile");
