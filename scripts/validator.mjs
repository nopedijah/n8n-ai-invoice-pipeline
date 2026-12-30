import {readFileSync, readdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export function validate(input, duplicate = false) {
  const doc = structuredClone(input);
  const reasons = [];
  for (const field of ['vendor','invoice_number','currency']) {
    doc[field] = typeof doc[field] === 'string' ? doc[field].trim().toUpperCase() || null : null;
    if (!doc[field]) reasons.push('missing ' + field);
  }
  if (!['USD','GBP','EUR','CAD','AUD'].includes(doc.currency)) reasons.push('unsupported currency');
  for (const field of ['invoice_date','due_date']) {
    const date = doc[field];
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || date.startsWith('0000') ||
        !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date) {
      reasons.push('invalid ' + field);
      doc[field] = null;
    }
  }
  if (doc.due_date < doc.invoice_date) reasons.push('date order');
  if (!Number.isFinite(doc.confidence) || doc.confidence < 0 || doc.confidence > 1) doc.confidence = null;
  if (doc.confidence < 0.90) reasons.push('low confidence');
  if (!Array.isArray(doc.line_items)) doc.line_items = [];
  if (!doc.line_items.length || doc.line_items.some(x => !x.description?.trim())) reasons.push('incomplete lines');
  const cents = value => Math.round(value * 100);
  const amounts = [doc.subtotal,doc.tax,doc.total,...doc.line_items.map(x => x.amount)];
  if (amounts.some(x => !Number.isFinite(x) || x < 0 || x > 1e9 || cents(x)/100 !== x) || !doc.total) {
    reasons.push('invalid amount');
  } else {
    const sum = doc.line_items.reduce((s,x) => s + cents(x.amount),0);
    if (sum !== cents(doc.subtotal) || sum + cents(doc.tax) !== cents(doc.total)) reasons.push('math mismatch');
  }
  if (duplicate) reasons.push('duplicate');
  return {...doc,reasons,status: reasons.length ? 'needs_review' : 'auto_approved'};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = new URL('../samples/',import.meta.url);
  const invoices = readdirSync(dir).filter(f => f.endsWith('.txt')).sort().map(file => {
    const text = readFileSync(new URL(file,dir),'utf8');
    const {extraction} = JSON.parse(readFileSync(new URL(file.replace('.txt','.json'),dir)));
    if (!text.includes(extraction.invoice_number)) throw Error('Unmatched fixture');
    const {invoice_number,status,reasons,total} = validate(extraction);
    return {invoice_number,status,total,reasons};
  });
  console.log(JSON.stringify({invoices,summary:Object.fromEntries(['auto_approved','needs_review'].map(
    status => [status,invoices.filter(i => i.status === status).length]))},null,2));
}
