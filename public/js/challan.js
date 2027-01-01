// Draw in A4 points so the printed and downloaded copies share one layout.
function challanPages(invoice, profile) {
  const canvas = document.createElement("canvas");
  canvas.width = 1190;
  canvas.height = 1684;
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  const pages = [];
  const columns = [16, 52, 308, 372, 452, 514, 579];
  const business = profile.businessName || "Your business";
  function font(size, bold) {
    ctx.font = (bold ? "bold " : "") + size + "px Arial, sans-serif";
  }
  function write(value, x, y, width, size = 11, align = "left", bold = false) {
    font(size, bold);
    ctx.textAlign = align;
    ctx.fillText(String(value ?? ""), x, y, width);
  }
  function line(x, y, endX, endY) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
  }
  function wrap(value, width, size) {
    font(size, true);
    const lines = [];
    for (const paragraph of String(value || "").split(/\r?\n/)) {
      let current = "";
      for (const word of paragraph.split(/\s+/)) {
        const next = current ? current + " " + word : word;
        if (current && ctx.measureText(next).width > width) {
          lines.push(current);
          current = word;
        } else current = next;
      }
      lines.push(current);
    }
    return lines;
  }
  let tableTop, y;
  const bottom = 682;
  function startPage() {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 595, 842);
    ctx.fillStyle = "#000";
    ctx.strokeRect(8, 16, 579, 792);
    write(business.toUpperCase(), 297, 46, 550, 22, "center", true);
    const address = wrap(profile.businessAddress, 545, 10);
    address.forEach((part, i) => write(part, 297, 62 + i * 12, 545, 10, "center", true));
    let top = 64 + address.length * 12;
    write(profile.businessCity, 297, top, 545, 10, "center", true);
    top += 17;
    write("Mobile No: " + (profile.businessMobile || ""), 20, top, 270);
    write("GSTIN: " + (profile.businessGstin || ""), 574, top, 270, 11, "right");
    line(16, top + 6, 579, top + 6);
    write("DELIVERY CHALLAN", 297, top + 22, 530, 18, "center", true);
    top += 27;
    line(16, top, 579, top);
    write("Name:", 20, top + 17, 52);
    write(invoice.deliveryName || invoice.customer, 83, top + 17, 311, 13, "left", true);
    write("Address:", 20, top + 37, 58);
    const recipient = wrap(invoice.deliveryAddress || invoice.customerAddress, 311, 10);
    recipient.forEach((part, i) => write(part, 83, top + 37 + i * 13, 311, 10, "left", true));
    write("GSTIN:", 20, top + 43 + recipient.length * 13, 52);
    write(invoice.deliveryGstin || invoice.customerGstin, 83, top + 43 + recipient.length * 13, 311, 10, "left", true);
    write("Challan No:", 409, top + 17, 79);
    write(invoice.challanNumber, 496, top + 17, 80, 12, "left", true);
    write("Challan Date:", 409, top + 37, 84);
    write(printDate(invoice.challanDate || invoice.issueDate), 496, top + 37, 80, 12, "left", true);
    tableTop = top + Math.max(118, 57 + recipient.length * 13);
    line(403, top, 403, tableTop - 6);
    line(16, tableTop, 579, tableTop);
    ["SR", "Item Name", "P.CH.No", "Qty", "Rate", "Amount"].forEach((label, i) =>
      write(label, (columns[i] + columns[i + 1]) / 2, tableTop + 16, columns[i + 1] - columns[i] - 4, 10, "center", true));
    line(16, tableTop + 23, 579, tableTop + 23);
    y = tableTop + 39;
  }
  function finishPage(last) {
    for (const x of columns.slice(1, -1)) line(x, tableTop, x, x >= 372 ? bottom + 22 : bottom);
    line(16, bottom, 579, bottom);
    line(16, bottom + 22, 579, bottom + 22);
    if (last) {
      write("Total:", 367, bottom + 15, 75, 12, "right", true);
      const quantities = new Map();
      for (const item of invoice.items) {
        const unit = item.unit || "Mtr";
        quantities.set(unit, (quantities.get(unit) || 0) + Number(item.quantity));
      }
      const qty = Array.from(quantities, ([unit, n]) => n.toFixed(2) + (quantities.size > 1 ? " " + unit : "")).join(", ");
      write(qty, 412, bottom + 15, 74, 11, "center", true);
      write(invoiceAmounts(invoice).subtotal.toFixed(2), 547, bottom + 15, 60, 11, "center", true);
      write("Remarks:", 21, 721, 65, 10, "left", true);
      const notes = wrap(invoice.notes, 396, 10);
      notes.forEach((part, i) => write(part, 21, 735 + i * Math.min(12, 47 / notes.length), 396, Math.min(10, 47 / notes.length)));
      write("Received By", 21, 791, 140, 10);
      line(436, 736, 436, 794);
      write("For, " + business, 575, 745, 133, 10, "right", true);
      write("Signature", 507, 792, 120, 10, "center");
    } else write("Continued on next page", 574, 724, 210, 10, "right");
    pages.push(canvas.toDataURL("image/jpeg", 0.96));
  }
  startPage();
  invoice.items.forEach((item, index) => {
    const parts = wrap([item.description, item.embroideryDetails].filter(Boolean).join("\n"), 250, 11);
    parts.forEach((part, i) => {
      if (y > bottom - 6) { finishPage(false); startPage(); }
      write(part, 55, y, 249);
      if (i === 0) {
        const values = [index + 1, item.pChNo, Number(item.quantity).toFixed(2) + " " + (item.unit || "Mtr"), Number(item.rate).toFixed(2), (item.quantity * item.rate).toFixed(2)];
        [0, 2, 3, 4, 5].forEach((col, n) => write(values[n], (columns[col] + columns[col + 1]) / 2, y, columns[col + 1] - columns[col] - 5, 11, "center"));
      }
      y += 15;
    });
    y += 4;
  });
  finishPage(true);
  return pages;
}

// Embed each rendered sheet once. Both copies in the page tree reuse its image.
function documentPdf(pages, copies) {
  const chunks = [];
  const offsets = [0];
  let length = 0;
  function append(data) {
    chunks.push(data);
    length += data.length;
  }
  function object(id, ...parts) {
    offsets[id] = length;
    append(id + " 0 obj\n");
    parts.forEach(append);
    append("\nendobj\n");
  }
  append("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  const count = pages.length;
  const firstPage = 3 + count * 2;
  const kids = Array.from({length: count * copies}, (_, i) => (firstPage + i) + " 0 R");
  object(2, "<< /Type /Pages /Count " + kids.length + " /Kids [" + kids.join(" ") + "] >>");
  pages.forEach((page, i) => {
    const compact = typeof page === "object";
    const jpeg = compact ? page.bytes : Uint8Array.from(atob(page.split(",")[1]), c => c.charCodeAt(0));
    const image = 3 + i * 2;
    object(image, "<< /Type /XObject /Subtype /Image /Width 1190 /Height 1684 " + (compact ? "/ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /FlateDecode" : "/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode") + " /Length " + jpeg.length + " >>\nstream\n", jpeg, "\nendstream");
    const draw = "q 595 0 0 842 0 0 cm /Sheet Do Q\n";
    object(image + 1, "<< /Length " + draw.length + " >>\nstream\n", draw, "endstream");
    for (let copy = 0; copy < copies; copy++) {
      const id = firstPage + copy * count + i;
      object(id, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Sheet " + image + " 0 R >> >> /Contents " + (image + 1) + " 0 R >>");
    }
  });
  const xref = length;
  append("xref\n0 " + offsets.length + "\n0000000000 65535 f \n");
  offsets.slice(1).forEach(offset => append(String(offset).padStart(10, "0") + " 00000 n \n"));
  append("trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF");
  return new Blob(chunks, {type: "application/pdf"});
}

async function compactPdfPage(dataUrl) {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 1190;
  canvas.height = 1684;
  const ctx = canvas.getContext("2d", {willReadFrequently:true});
  ctx.fillStyle = "#fff";
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const rgba = ctx.getImageData(0,0,canvas.width,canvas.height).data;
  const stride = Math.ceil(canvas.width / 8);
  const packed = new Uint8Array(stride * canvas.height);
  packed.fill(255);
  for (let y=0;y<canvas.height;y++) {
    for (let x=0;x<canvas.width;x++) {
      const pixel=(y*canvas.width+x)*4;
      const luminance=rgba[pixel]*0.299+rgba[pixel+1]*0.587+rgba[pixel+2]*0.114;
      if (luminance < 185) packed[y*stride+(x>>3)] &= ~(128>>(x&7));
    }
  }
  const stream = new Blob([packed]).stream().pipeThrough(new CompressionStream("deflate"));
  return {bytes:new Uint8Array(await new Response(stream).arrayBuffer())};
}

async function downloadPdf(pages, copies, type, number) {
  try {
    const compact = [];
    for (const page of pages) compact.push(await compactPdfPage(page));
    const pdf = documentPdf(compact, copies);
    if (pdf.size > 80 * 1024) {
      showToast("This document exceeds 80 KB. Split it into smaller documents before downloading.");
      return;
    }
    const url = URL.createObjectURL(pdf);
    const link = document.createElement("a");
    link.href = url;
    link.download = type + "_" + String(number).replace(/[^\p{L}\p{N}._-]+/gu, "_") + ".pdf";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch {
    showToast("Could not prepare the compact PDF. Try again using an up-to-date browser.");
  }
}

function sharePdf(pages, copies, type, number, customer) {
  try {
    const safeNumber = String(number).replace(/[^\\p{L}\\p{N}._-]+/gu, "_");
    const file = new File([documentPdf(pages, copies)], type + "_" + safeNumber + ".pdf", {type: "application/pdf"});
    const shareData = {
      files: [file],
      title: "Bill " + number,
      text: "Hello " + (customer || "") + ", please find bill " + number + " attached."
    };
    if (navigator.share && navigator.canShare?.({files: [file]})) {
      navigator.share(shareData).catch(error => {
        if (error.name !== "AbortError") showToast("Could not share this bill. Try downloading the PDF instead.");
      });
      return;
    }
    downloadPdf(pages, copies, type, number);
    showToast("PDF downloaded. Open WhatsApp and attach it to your customer chat.");
  } catch {
    showToast("Could not prepare the PDF for sharing. Try downloading it instead.");
  }
}

function invoicePages(invoice, profile) {
  const canvas = document.createElement("canvas");
  canvas.width = 1190;
  canvas.height = 1684;
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  const pages = [];
  const x = [10, 34, 201, 271, 328, 399, 475, 520, 585];
  const number = invoice.billNumber || invoice.number;
  const a = invoiceAmounts(invoice);
  const business = profile.businessName || "Your business";

  function rule(left, top, right, bottom) {
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(right, bottom);
    ctx.stroke();
  }
  function text(value, left, baseline, width, bold = false, size = 9, align = "left") {
    ctx.font = (bold ? "bold " : "") + size + "px Arial, sans-serif";
    ctx.textAlign = align;
    ctx.fillText(String(value ?? ""), left, baseline, width);
  }
  function wrap(value, width) {
    ctx.font = "9px Arial, sans-serif";
    const lines = [];
    for (const paragraph of String(value || "").split(/\r?\n/)) {
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        const next = line ? line + " " + word : word;
        if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; }
        else line = next;
      }
      lines.push(line);
    }
    return lines;
  }

  function party(lines, left, top) {
    for (const [value, bold] of lines) {
      for (const part of wrap(value, 274)) {
        text(part, left, top, 274, bold);
        top += 14;
      }
    }
    return top;
  }
  let tableTop, y;
  const bodyEnd = 558;
  function startPage() {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 595, 842);
    ctx.fillStyle = "black";
    ["Original", "Duplicate", "Triplicate"].forEach((copy, i) => {
      const left = 438 + i * 50;
      ctx.strokeRect(left, 8, 6, 6);
      if (copy === (invoice.copyType || "Original")) text("✓", left, 14, 7, true, 8);
      text(copy, left + 9, 14, 40, true, 7);
    });
    text("TAX INVOICE", 298, 31, 280, true, 12, "center");
    const seller = party([[business, true], ["Address: " + [profile.businessAddress, profile.businessCity].filter(Boolean).join(", ")], ["Mobile: " + (profile.businessMobile || "")], ["GSTIN: " + (profile.businessGstin || ""), true], ["PAN: " + (profile.businessPan || ""), true]], 16, 61);
    text("Bill No.: " + number, 303, 61, 135, true);
    text("Bill Date: " + printDate(invoice.billDate || invoice.issueDate), 449, 61, 132, true);
    rule(298, 67, 585, 67);
    rule(442, 46, 442, 67);
    const address = [invoice.customerAddress, invoice.customerCity, invoice.customerState].filter(Boolean).join(", ");
    const buyer = party([["Bill to: " + invoice.customer, true], ["GSTIN: " + (invoice.customerGstin || "")], ["PAN: " + (invoice.customerPan || "")], ["Address: " + address]], 303, 85);
    tableTop = Math.max(158, seller, buyer);
    ctx.strokeRect(10, 46, 575, tableTop - 46);
    rule(298, 46, 298, tableTop);
    ["Sr", "Product/Service", "P. Ch. No", "Ch. No", "HSN/SAC", "Qty", "Rate", "Total (₹)"].forEach((v, i) =>
      text(v, (x[i] + x[i+1])/2, tableTop + 12, x[i+1]-x[i]-4, true, 9, "center"));
    rule(10, tableTop + 17, 585, tableTop + 17);
    y = tableTop + 29;
  }
  function finishPage(last) {
    for (const col of x) rule(col, tableTop, col, last ? 580 : bodyEnd);
    rule(10, bodyEnd, 585, bodyEnd);
    if (last) {
      text("Sub Total", 38, 573, 160, true);
      text(quantitySummary(invoice.items), 472, 573, 69, false, 9, "right");
      text(a.subtotal.toFixed(2), 581, 573, 58, true, 9, "right");
      const totals = [
        [`Discount (${a.discountRate}%)`, a.discount], ["Taxable Amount", a.taxableAmount],
        [`CGST (${a.cgstRate}%)`, a.cgst], [`SGST (${a.sgstRate}%)`, a.sgst],
        ["Total TAX", a.totalTax], ["Net Amount", a.netAmount], ["Round Amount", a.roundAmount]
      ];
      totals.forEach(([label, value], i) => {
        const top = 580 + i * 16;
        ctx.strokeRect(10, top, 575, 16);
        rule(372, top, 372, top + 16);
        text(label, 368, top+11, 350, true, 9, "right");
        text(value.toFixed(2), 581, top+11, 200, true, 9, "right");
      });
      ctx.strokeRect(10, 692, 575, 139);
      rule(298, 692, 298, 831);
      rule(10, 763, 585, 763);
      text("Bank Details", 16, 706, 270, true);
      text("Bank Name:   " + (profile.bankName || ""), 16, 721, 274);
      text("A/C Holder:   " + (profile.bankAccountHolder || ""), 16, 736, 274);
      text("A/C No:   " + (profile.bankAccountNumber || ""), 16, 751, 156);
      text("IFSC:   " + (profile.bankIfsc || ""), 176, 751, 117);
      text("Amount chargeable (in words)", 303, 706, 276);
      wrap(amountInWords(a.roundAmount), 266).forEach((part, i) => text(part, 303, 721 + i*12, 275, true));
      text("Customer’s seal & signature:", 16, 778, 275, true);
      text("For, " + business, 580, 778, 275, false, 9, "right");
      text("Signature", 580, 825, 275, false, 9, "right");
    } else text("Continued on next page", 581, bodyEnd + 17, 230, false, 9, "right");
    pages.push(canvas.toDataURL("image/jpeg", 0.96));
  }
  startPage();
  invoice.items.forEach((item, index) => {
    const parts = wrap([item.description, item.embroideryDetails].filter(Boolean).join("\n"), 159);
    parts.forEach((part, i) => {
      if (y > bodyEnd - 4) { finishPage(false); startPage(); }
      text(part, 37, y, 160);
      if (i === 0) {
        text(index + 1, 22, y, 20, false, 9, "center");
        [item.pChNo, item.challanNo || invoice.challanNumber, item.hsnSac].forEach((v, n) =>
          text(v || "–", (x[n+2]+x[n+3])/2, y, x[n+3]-x[n+2]-4, false, 9, "center"));
        text(Number(item.quantity).toFixed(2) + " " + (item.unit || "Mtr"), 472, y, 69, false, 9, "right");
        text(Number(item.rate).toFixed(2), 517, y, 39, false, 9, "right");
        text((item.quantity * item.rate).toFixed(2), 581, y, 58, false, 9, "right");
      }
      y += 13;
    });
    y += 2;
  });
  if (invoice.notes) {
    for (const part of wrap("Remarks: " + invoice.notes, 159)) {
      if (y > bodyEnd - 4) { finishPage(false); startPage(); }
      text(part, 37, y, 160);
      y += 13;
    }
  }
  finishPage(true);
  return pages;
}
