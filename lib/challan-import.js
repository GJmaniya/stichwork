export function parseChallan(text) {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const nameIndex = lines.findIndex(line => /^Name\s*:/i.test(line));
  if (nameIndex < 0) throw new Error("Could not read the challan customer. Use a clear Stitchworks delivery challan.");
  const customer = lines[nameIndex].replace(/^Name\s*:\s*/i, "").split(/Challan\s*No/i)[0].trim();
  const recipient = lines.slice(nameIndex + 1);
  const number = text.match(/Challan\s*No\s*:?\s*(\d+)/i)?.[1] || "";
  const dateParts = text.match(/Challan\s*Date\s*:\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})/i);
  const addressStart = recipient.findIndex(line => /^Address\s*:/i.test(line));
  const gst = recipient.findIndex(line => /^GSTIN\s*:/i.test(line));
  const address = addressStart < 0 ? "" : recipient.slice(addressStart, gst >= 0 ? gst : addressStart + 1)
    .map(line => line.replace(/^Address\s*:\s*/i, "").split(/Challan\s*Date/i)[0].trim()).join(" ");
  const items = [];
  for (const line of lines) {
    const item = line.match(/^\s*\d+\s*[|]?\s*(.+?)\s+(\d+)\s+(\d[\d,]*(?:\.\d+)?)\s+([A-Za-z]+)\s+(\d[\d,]*(?:\.\d+)?)\s+([\d,.]+)\s*$/);
    if (!item) continue;
    items.push({description:item[1].trim(),pChNo:item[2],quantity:Number(item[3].replaceAll(",","")),unit:item[4],rate:Number(item[5].replaceAll(",",""))});
  }
  if (!customer || !items.length) throw new Error("Could not read the challan line items reliably. Try a clearer PDF.");
  return {
    documentType:"challan",customer,deliveryName:customer,deliveryAddress:address,
    deliveryGstin:recipient.find(line => /^GSTIN\s*:/i.test(line))?.replace(/^GSTIN\s*:\s*/i,"") || "",
    challanNumber:number,challanDate:dateParts ? dateParts[3]+"-"+dateParts[2].padStart(2,"0")+"-"+dateParts[1].padStart(2,"0") : "",
    notes:"",items
  };
}
