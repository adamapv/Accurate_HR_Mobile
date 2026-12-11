// Uniforms' own rules: a company keeps one stockroom of uniform, every change to it is a line in an append-only ledger, and what a person holds is what was issued to them less what
// they gave back. The Worker (src/index.mjs), the web app (public/app.js, public/uniforms.js) and the phone app (its own repo, Accurate_HR_Mobile, which copies this file) all use this
// one module, so what may be saved, what stock is, what a person holds and when an item is outside its rules are the same everywhere. Logic only: nothing here reads the page,
// storage or the clock (the day is always passed in).
//
// The ledger. Every movement has a signed `delta`, the change it made to the stockroom: receive and return add, issue and write_off take away, adjust is either. Stock on hand is the
// SUM of delta; there is no stored count to drift. A person holds what their issue and return movements add up to (an issue takes from the stockroom and gives to the person, a return the
// other way); a write-off of what a person has handed in is a return followed by a write_off, so the shelf never gains something worn out.
import { atLeast, can } from './access.js';
import { tenure } from './field-core.js';

export const KINDS = ['receive', 'issue', 'return', 'write_off', 'adjust'];
export const KIND_WORDS = { receive: 'Received', issue: 'Issued', return: 'Taken back', write_off: 'Written off', adjust: 'Adjusted' };
export const NAME_MAX = 120;
export const CATEGORY_MAX = 60;
export const CODE_MAX = 60;
export const NOTES_MAX = 500;
export const REASON_MAX = 200;
export const COLOUR_MAX = 40;
export const SIZE_MAX = 20;
export const MAX_QTY = 1000;      // the most of one variant in one line
export const MAX_LINES = 40;      // the most lines in one issue, receipt or write-off (one atomic batch, under D1's limits)
export const MAX_VARIANTS = 300;  // the most variants (colour and size) one item carries
export const MAX_TYPES = 50;
export const MAX_REORDER = 100000;
// Sizes offered as buttons when an item's variants are being set up: a company can type any others.
export const STANDARD_SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', '6XL', '7XL'];
export const CATEGORY_HINTS = ['Shirts and polos', 'Jackets and hoodies', 'Hi-vis', 'Caps and beanies', 'Safety headwear', 'Other'];
export const WORDS = {
  screen: 'Uniforms', mine: 'My uniforms', empty: 'You haven’t been issued any uniform.', waiting: 'Confirm you received these',
  confirm: 'Confirm receipt', confirmed: 'Confirmed', stockroom: 'Stockroom',
};

const two = s => String(s == null ? '' : s).trim();
const clip = (s, n) => two(s).replace(/\s+/g, ' ').slice(0, n);
export const clipText = clip;
// A name, colour or size as a key for matching (any case, one space between words), so an upload finds what is already there.
export const cleanLabel = s => two(s).replace(/\s+/g, ' ').toLowerCase();
const int = v => { const n = Number(v); return v !== '' && v != null && Number.isInteger(n) ? n : null; };
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const ymdOk = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

// ---- money: a price or cost typed in dollars, kept as cents ----
// null when blank, false when it is not a sum of money.
export function moneyCents(v) {
  const s = two(v).replace(/[$,\s]/g, '');
  if (!s) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return false;
  return Math.round(Number(s) * 100);
}
export const dollars = cents => (cents == null || cents === '' ? '' : (Number(cents) / 100).toFixed(2));
export const moneyWords = cents => (cents == null || cents === '' ? '' : `$${(Number(cents) / 100).toFixed(2)}`);

// ---- what a variant is called ----
export const variantLabel = v => [two(v?.colour), two(v?.size)].filter(Boolean).join(' · ') || 'Standard';
export const lineLabel = l => `${two(l?.item_name) || 'Item'}${variantLabel(l) === 'Standard' ? '' : ` · ${variantLabel(l)}`}`;
const sameKey = v => `${two(v.colour).toLowerCase()}\n${two(v.size).toLowerCase()}`;

// ---- the cleaned catalogue ----
// Cleans one variant as sent by the item form: { colour, size, reorder_level, active, id? }. Blank colour and size mean the item has one kind.
function cleanVariant(v, i) {
  const x = v || {};
  const reorder = x.reorder_level === undefined || x.reorder_level === '' || x.reorder_level == null ? 0 : int(x.reorder_level);
  if (reorder === null || reorder < 0 || reorder > MAX_REORDER) return { error: `Line ${i + 1}: the reorder level is a whole number of 0 or more` };
  return { value: { id: two(x.id) || null, colour: clip(x.colour, COLOUR_MAX), size: clip(x.size, SIZE_MAX), reorder_level: reorder, active: x.active === undefined ? 1 : x.active ? 1 : 0 } };
}
export function cleanVariants(list) {
  if (!Array.isArray(list)) return { error: 'send the variants as a list' };
  if (list.length > MAX_VARIANTS) return { error: `An item can have up to ${MAX_VARIANTS} colour and size choices` };
  const out = [], seen = new Map();
  for (let i = 0; i < list.length; i++) {
    const r = cleanVariant(list[i], i);
    if (r.error) return r;
    const key = sameKey(r.value);
    if (seen.has(key)) return { error: `${variantLabel(r.value)} is listed twice` };
    seen.set(key, true);
    out.push(r.value);
  }
  return { variants: out };
}
// Cleans an item as sent by the form. Returns { values, variants } or { error }. `existing` is the item being changed (a field not sent keeps what it had); `variants` is undefined when the
// body did not send any (they stay as they are). The rules are all optional: available_types empty means everyone; min_months, qty_per_period and period_months are null for none.
export function cleanItem(body, existing = null) {
  const b = body || {}, was = existing || {};
  const name = clip(b.name === undefined ? was.name : b.name, NAME_MAX);
  if (!name) return { error: 'name the item' };
  const text = (k, n) => (b[k] === undefined ? (was[k] ?? null) : (clip(b[k], n) || null));
  const notes = b.notes === undefined ? (was.notes ?? null) : (two(b.notes).slice(0, NOTES_MAX) || null);
  let price_cents = was.price_cents ?? null;
  if (b.price_cents !== undefined) { const n = b.price_cents === null || b.price_cents === '' ? null : int(b.price_cents); if (n !== null && n < 0) return { error: 'the price can’t be less than nothing' }; price_cents = n; }
  else if (b.price !== undefined) { const c = moneyCents(b.price); if (c === false) return { error: 'the price is a sum of money, such as 46.00' }; price_cents = c; }
  const rawTypes = b.available_types === undefined ? (was.available_types || []) : b.available_types;
  if (!Array.isArray(rawTypes)) return { error: 'send the employee types as a list' };
  const available_types = [...new Set(rawTypes.map(x => two(x)).filter(Boolean))];
  if (available_types.length > MAX_TYPES) return { error: `Choose up to ${MAX_TYPES} employee types` };
  const num = (k, lo, hi, what) => {
    if (b[k] === undefined) return { value: was[k] ?? null };
    if (b[k] === null || b[k] === '') return { value: null };
    const n = int(b[k]);
    if (n === null || n < lo || n > hi) return { error: `${what} is a whole number from ${lo} to ${hi}` };
    return { value: n };
  };
  const mm = num('min_months', 0, 240, 'Months of service'), qp = num('qty_per_period', 0, 1000, 'The quantity allowed'), pm = num('period_months', 1, 120, 'The period');
  for (const r of [mm, qp, pm]) if (r.error) return r;
  const period_months = qp.value ? (pm.value || 12) : null;   // a quantity needs a period: a year, unless said
  const values = { name, category: text('category', CATEGORY_MAX), supplier_code: text('supplier_code', CODE_MAX), notes, price_cents, available_types,
    min_months: mm.value || null, qty_per_period: qp.value || null, period_months, active: b.active === undefined ? (was.active ?? 1) : b.active ? 1 : 0,
    stocked: b.stocked === undefined ? (was.stocked ?? 1) : b.stocked ? 1 : 0 };
  // Taking it from the shelf needs a shelf: something only bought when asked cannot be taken.
  values.self_serve = values.stocked && (b.self_serve === undefined ? !!was.self_serve : !!b.self_serve) ? 1 : 0;
  if (b.variants === undefined) return { values, variants: undefined };
  const v = cleanVariants(b.variants);
  return v.error ? v : { values, variants: v.variants };
}
// Splits "XS, S M  L" into sizes, each once, in the order typed.
export const parseSizes = text => [...new Set(String(text || '').split(/[,;\n]+|\s{2,}/).map(s => clip(s, SIZE_MAX)).filter(Boolean))];

// ---- the ledger ----
export const deltaOf = (kind, qty) => (kind === 'receive' || kind === 'return' ? qty : kind === 'issue' || kind === 'write_off' ? -qty : qty);
// What is on hand: the sum of the movements' deltas.
export const onHand = rows => (rows || []).reduce((s, r) => s + (Number(r.delta) || 0), 0);
// What a person holds, from their issue and return movements ([{ variant_id, kind, delta }]): [{ variant_id, qty }], only what is more than none.
export function holdings(rows) {
  const by = new Map();
  for (const r of rows || []) {
    if (r.kind !== 'issue' && r.kind !== 'return') continue;
    by.set(r.variant_id, (by.get(r.variant_id) || 0) - (Number(r.delta) || 0));
  }
  return [...by].filter(([, q]) => q > 0).map(([variant_id, qty]) => ({ variant_id, qty }));
}
// 'out' (none left), 'low' (at or under its reorder level) or 'ok'.
export const stockState = (onHandQty, reorderLevel) => (Number(onHandQty) <= 0 ? 'out' : Number(reorderLevel) > 0 && Number(onHandQty) <= Number(reorderLevel) ? 'low' : 'ok');
export const STOCK_WORDS = { out: 'None left', low: 'Running low', ok: 'In stock' };
export const STOCK_TONE = { out: 'danger', low: 'warn', ok: 'ok' };
// Whether a movement that took stock from `before` to `after` crossed down through a reorder level, which is what tells the stores people.
export const lowCrossed = (before, after, level) => Number(level) > 0 && Number(before) > Number(level) && Number(after) <= Number(level);

// A reference for a retried send: 8 to 64 letters, digits, - or _. null for none, false when it is not one.
export function cleanRef(v) {
  if (v === undefined || v === null || v === '') return null;
  const s = String(v);
  return /^[A-Za-z0-9_-]{8,64}$/.test(s) ? s : false;
}
// The reference a line of a send carries, so a retry of the whole send counts every line once.
export const lineRef = (ref, i) => (ref ? `${ref}#${i}` : null);

// A list of lines ([{ variant_id, qty }]) cleaned: each variant once (the quantities of repeats add), each quantity a whole number of 1 to MAX_QTY. { lines } or { error }.
export function cleanLines(list, { max = MAX_LINES } = {}) {
  if (!Array.isArray(list) || !list.length) return { error: 'choose at least one item' };
  const by = new Map();
  for (const l of list) {
    const id = two(l?.variant_id), q = int(l?.qty);
    if (!id) return { error: 'choose the item for every line' };
    if (q === null || q < 1 || q > MAX_QTY) return { error: `The quantity is a whole number from 1 to ${MAX_QTY}` };
    const prev = by.get(id) || { variant_id: id, qty: 0, unit_cost_cents: null };
    prev.qty += q;
    if (l.unit_cost_cents !== undefined || l.unit_cost !== undefined) {
      const c = l.unit_cost_cents !== undefined ? (l.unit_cost_cents === null || l.unit_cost_cents === '' ? null : int(l.unit_cost_cents)) : moneyCents(l.unit_cost);
      if (c === false || (c !== null && c < 0)) return { error: 'the cost is a sum of money, such as 46.00' };
      prev.unit_cost_cents = c;
    }
    by.set(id, prev);
  }
  const lines = [...by.values()];
  if (lines.some(l => l.qty > MAX_QTY)) return { error: `The quantity is a whole number from 1 to ${MAX_QTY}` };
  if (lines.length > max) return { error: `Up to ${max} different items at a time` };
  return { lines };
}
const reasonOf = (b, need, what) => { const r = clip(b?.reason, REASON_MAX); return need && !r ? { error: `say ${what}` } : { reason: r || null }; };
// Stock coming in: lines with an optional cost each, and a note (a supplier order number, a delivery docket). { values: { lines, reason, ref } } or { error }.
export function cleanReceive(body) {
  const ref = cleanRef(body?.client_ref);
  if (ref === false) return { error: 'client_ref must be 8 to 64 letters, digits, - or _' };
  const l = cleanLines(body?.lines); if (l.error) return l;
  return { values: { lines: l.lines, reason: reasonOf(body, false).reason, ref } };
}
// Uniform going out to a person: { values: { employee_id, lines, note, override_reason, ref } } or { error }. The override reason is only read when the issue is outside the item's rules.
export function cleanIssue(body) {
  const ref = cleanRef(body?.client_ref);
  if (ref === false) return { error: 'client_ref must be 8 to 64 letters, digits, - or _' };
  const employee_id = two(body?.employee_id);
  if (!employee_id) return { error: 'choose who it is for' };
  const l = cleanLines(body?.lines); if (l.error) return l;
  return { values: { employee_id, lines: l.lines.map(({ variant_id, qty }) => ({ variant_id, qty })), note: clip(body?.note, REASON_MAX) || null, override_reason: clip(body?.override_reason, REASON_MAX) || null, ref } };
}
// Uniform handed back by a person: good (back on the shelf) or worn out or damaged (written off at once, so the shelf never gains it). A write-off needs its reason.
export const RETURN_CONDITIONS = [['good', 'Good: back on the shelf'], ['write_off', 'Worn out or damaged: write it off']];
export function cleanReturn(body) {
  const ref = cleanRef(body?.client_ref);
  if (ref === false) return { error: 'client_ref must be 8 to 64 letters, digits, - or _' };
  const employee_id = two(body?.employee_id);
  if (!employee_id) return { error: 'choose who is handing it back' };
  const condition = two(body?.condition) || 'good';
  if (!RETURN_CONDITIONS.some(c => c[0] === condition)) return { error: 'say whether it is good or worn out' };
  const r = reasonOf(body, condition === 'write_off', 'why it is being written off'); if (r.error) return r;
  const l = cleanLines(body?.lines); if (l.error) return l;
  return { values: { employee_id, lines: l.lines.map(({ variant_id, qty }) => ({ variant_id, qty })), condition, reason: r.reason, ref } };
}
// Stock taken off the shelf that no one holds (damaged, lost, worn out): the reason is required.
export function cleanWriteOff(body) {
  const ref = cleanRef(body?.client_ref);
  if (ref === false) return { error: 'client_ref must be 8 to 64 letters, digits, - or _' };
  const r = reasonOf(body, true, 'why it is being written off'); if (r.error) return r;
  const l = cleanLines(body?.lines); if (l.error) return l;
  return { values: { lines: l.lines.map(({ variant_id, qty }) => ({ variant_id, qty })), reason: r.reason, ref } };
}
// A correction to what the shelf holds (some found, some missing): a signed change and why. Stock still can't go below nothing.
export function cleanAdjust(body) {
  const ref = cleanRef(body?.client_ref);
  if (ref === false) return { error: 'client_ref must be 8 to 64 letters, digits, - or _' };
  const variant_id = two(body?.variant_id);
  if (!variant_id) return { error: 'choose the item' };
  const delta = int(body?.delta);
  if (delta === null || delta === 0 || Math.abs(delta) > MAX_QTY) return { error: `The change is a whole number from 1 to ${MAX_QTY}, up or down` };
  const r = reasonOf(body, true, 'why the count is changing'); if (r.error) return r;
  return { values: { variant_id, delta, reason: r.reason, ref } };
}

// ---- stocktakes ----
// A stocktake is a count of what is really on the shelf. Each colour and size counted keeps what was counted AND what the ledger said at that moment; closing adds an adjustment of the
// difference to the ledger (never "set the shelf to this number"), so whatever was given out or received while the counting went on is kept. Only one is being counted at a time.
export const STOCKTAKE_NAME_MAX = 80;
export const MAX_COUNT = 100000;      // the most of one colour and size that can be counted
export const MAX_COUNT_LINES = 100;   // the most counts saved in one send
export const STOCKTAKE_WORDS = { counting: 'Counting', closed: 'Closed', cancelled: 'Cancelled' };
export const STOCKTAKE_TONE = { counting: 'info', closed: 'ok', cancelled: 'neutral' };
export const signed = n => (Number(n) > 0 ? `+${Number(n)}` : String(Number(n) || 0));
// Whether two category names are the same one (any case, spaces squeezed).
export const sameCategory = (a, b) => cleanLabel(a) === cleanLabel(b);
export const stocktakeName = today => `Stocktake ${dayText(today)}`.trim();
export const scopeWords = category => (category ? `${category} only` : 'Everything');
// Starting one: { values: { name, category } }. A blank name is "Stocktake 3 Dec 2026"; a blank category is everything.
export function cleanStocktakeStart(body, today) {
  return { values: { name: clip(body?.name, STOCKTAKE_NAME_MAX) || stocktakeName(today), category: clip(body?.category, CATEGORY_MAX) || null } };
}
// Counts as sent: { lines: [{ variant_id, counted }] }, counted a whole number from 0 (blank takes a count back, so that colour and size is not counted again). Each colour and size once.
export function cleanCounts(body) {
  const list = body?.lines;
  if (!Array.isArray(list) || !list.length) return { error: 'enter at least one count' };
  if (list.length > MAX_COUNT_LINES) return { error: `Up to ${MAX_COUNT_LINES} counts at a time` };
  const seen = new Set(), lines = [];
  for (const l of list) {
    const variant_id = two(l?.variant_id);
    if (!variant_id) return { error: 'choose the item for every count' };
    if (seen.has(variant_id)) return { error: 'each colour and size is counted once at a time' };
    seen.add(variant_id);
    const blank = l?.counted === undefined || l?.counted === null || two(l?.counted) === '', n = blank ? null : int(l.counted);
    if (!blank && (n === null || n < 0 || n > MAX_COUNT)) return { error: `A count is a whole number from 0 to ${MAX_COUNT}` };
    lines.push({ variant_id, counted: n });
  }
  return { lines };
}
// What a count came to: more than the ledger said is positive, fewer is negative.
export const differenceOf = l => Number(l?.counted) - Number(l?.expected);
// A stocktake's counts in numbers: how many were counted, how many came out different, the units found and the units missing, and the net.
export function countSummary(lines) {
  let changed = 0, up = 0, down = 0;
  for (const l of lines || []) { const d = differenceOf(l); if (d > 0) { changed++; up += d; } else if (d < 0) { changed++; down -= d; } }
  return { counted: (lines || []).length, changed, up, down, net: up - down };
}
// Whether an item is kept in the stockroom (the default) or only bought when someone asks for it. One that is bought on request has no shelf: it is not counted, never "runs low",
// and an approved request for it goes on the To order list as something to buy for that person. `x` is an item or a catalogue row.
export const isStocked = x => x?.stocked !== 0 && x?.stocked !== false;
// Whether a person may take an item from the shelf themselves, without asking (the item's switch).
export const isSelfServe = x => x?.self_serve === 1 || x?.self_serve === true;
// Whether a colour and size is part of a stocktake that covers `category` (blank: everything): in that category, and either still offered (and kept in stock) or still holding some (a
// retired colour, or one that stopped being kept in stock, with stock on the shelf is counted too) or already counted. `row` is a catalogue row ({ category, active, item_active, stocked, on_hand }).
export const inStocktake = (row, category, counted = false) => (!category || sameCategory(row.category, category)) && (counted || (!!row.active && !!row.item_active && isStocked(row)) || Number(row.on_hand) !== 0);
// The colours and sizes to count, with how many there are and how many are counted: `counted` is the ids already counted.
export function countList(rows, category, counted) {
  const done = counted instanceof Set ? counted : new Set(counted || []);
  const list = (rows || []).filter(r => inStocktake(r, category, done.has(r.id)));
  return { list, total: list.length, counted: list.filter(r => done.has(r.id)).length };
}
// Counts that cannot be closed yet: one that takes stock off when so much has gone out since it was made that taking it off now would leave the shelf below nothing (the count was
// wrong, or the stock was never there). `lines` have { variant_id, counted, expected }; `stockNow` is what the ledger says now, a Map or an object by colour and size.
export function closeConflicts(lines, stockNow) {
  const now = v => Number(stockNow instanceof Map ? stockNow.get(v) : stockNow?.[v]) || 0, out = [];
  for (const l of lines || []) {
    const d = differenceOf(l);
    if (d < 0 && now(l.variant_id) + d < 0) out.push({ variant_id: l.variant_id, counted: l.counted, expected: l.expected, now: now(l.variant_id), after: now(l.variant_id) + d });
  }
  return out;
}
export const conflictText = (conflicts, labelOf) => `Count these again before closing: ${conflicts.map(c =>
  `${labelOf(c.variant_id)} (counted ${c.counted}, but ${c.now} ${c.now === 1 ? 'is' : 'are'} on the shelf now and the count would take off ${c.expected - c.counted})`).join('; ')}`;

// ---- the item's rules, shown as warnings on an issue ----
// Whole months from a start day to `today` ('YYYY-MM-DD'), the way FieldCore.tenure counts them; null when either day is not one.
export function serviceMonths(start, today) {
  const a = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(start || '')), b = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(today || ''));
  if (!a || !b) return null;
  return (Number(b[1]) - Number(a[1])) * 12 + Number(b[2]) - Number(a[2]) - (Number(b[3]) < Number(a[3]) ? 1 : 0);
}
// A day plus whole months, the day kept (or the month's last day when it is shorter).
export function addMonths(ymd, n) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || ''));
  if (!m) return '';
  const total = Number(m[1]) * 12 + (Number(m[2]) - 1) + n, y = Math.floor(total / 12), mo = total % 12;
  const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  return `${String(y).padStart(4, '0')}-${String(mo + 1).padStart(2, '0')}-${String(Math.min(Number(m[3]), last)).padStart(2, '0')}`;
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dayText = ymd => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || '')); return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : ''; };
// How many of an item a person was issued in the period that ends today, less what they gave back in it. `rows` are their issue and return movements for the item
// ([{ kind, delta, created_at }]), any age: the period is applied here.
export function usedInPeriod(rows, today, periodMonths) {
  const from = addMonths(today, -periodMonths);
  let n = 0;
  for (const r of rows || []) {
    const d = String(r.created_at || '').slice(0, 10);
    if (d < from) continue;
    if (r.kind === 'issue') n -= Number(r.delta) || 0; else if (r.kind === 'return') n -= Number(r.delta) || 0;
  }
  return Math.max(0, n);
}
const firstName = p => String(p?.name || '').trim().split(/\s+/)[0] || 'They';
export const periodWords = months => (months % 12 === 0 ? (months === 12 ? 'a year' : `${months / 12} years`) : months === 1 ? 'a month' : `${months} months`);
// Whether giving `requested` of an item to a person is inside its rules. `used` is what the person was issued in the item's period (usedInPeriod). Returns { ok, warnings: [{ code, text }] }:
// a warning is never a refusal, the storeperson can carry on with a reason, which is kept with the issue.
// `opts.you` words it to the person asking ("You have been here 2 months") instead of about them ("Sam has been here 2 months").
export function eligibility(item, person, used, today, requested = 1, opts = {}) {
  const warnings = [], it = item || {}, name = two(it.name) || 'This item', who = opts.you ? 'You' : firstName(person), has = opts.you ? 'have' : 'has';
  const types = it.available_types || [];
  if (types.length && !types.includes(person?.employee_type_id)) warnings.push({ code: 'type', text: `${name} isn’t offered to ${opts.you ? 'your kind of employee' : two(person?.type_name) || 'their employee type'}` });
  if (it.min_months > 0) {
    const months = serviceMonths(person?.start_date, today);
    if (months === null) warnings.push({ code: 'service', text: `${name} is for people who have been here ${plural(it.min_months, 'month')}, and ${who} ${has} no start date on file` });
    else if (months < it.min_months) warnings.push({ code: 'service', text: `${name} is available after ${plural(it.min_months, 'month')} with the company, from ${dayText(addMonths(person.start_date, it.min_months))} (${opts.you ? 'you have' : `${who} has`} been here ${tenure(person.start_date, today)})` });
  }
  if (it.qty_per_period > 0 && it.period_months > 0 && (Number(used) || 0) + requested > it.qty_per_period) {
    warnings.push({ code: 'quantity', text: `${who} would have ${(Number(used) || 0) + requested} of ${name} in ${periodWords(it.period_months)}, and the limit is ${it.qty_per_period}` });
  }
  return { ok: warnings.length === 0, warnings };
}
// The warnings for a whole issue: `lines` ([{ variant_id, qty }]), `variants` ({ [variant_id]: { item_id } }), `items` ({ [item_id]: item }), `usedByItem` ({ [item_id]: number }). One list, each with its item.
export function issueWarnings(lines, variants, items, person, usedByItem, today, opts = {}) {
  const qtyByItem = new Map();
  for (const l of lines || []) { const v = variants?.[l.variant_id]; if (v) qtyByItem.set(v.item_id, (qtyByItem.get(v.item_id) || 0) + l.qty); }
  const out = [];
  for (const [item_id, qty] of qtyByItem) {
    const item = items?.[item_id];
    if (!item) continue;
    for (const w of eligibility(item, person, usedByItem?.[item_id] || 0, today, qty, opts).warnings) out.push({ ...w, item_id, item_name: item.name });
  }
  return out;
}

// ---- what a person confirms ----
export function confirmProblem(name) { return two(name).length >= 2 ? '' : 'Type your full name to confirm'; }
export const confirmDraft = (name, ref) => ({ signature_name: two(name), client_ref: ref || undefined });
export const CONFIRM_STATEMENT = 'I confirm I received the uniform listed here.';
// A person's issues cleaned for display: the ones still waiting for them to confirm first.
export const waitingFor = issues => (issues || []).filter(i => !i.acknowledged_at);

// ---- who can do what ----
// The storeperson: Everyone with Can change stock. Others with the area read: Everyone sees all stock, Their team their team's holdings, Their own their own.
export const isStoreperson = access => can(access, 'uniforms', 'edit') && atLeast(access, 'uniforms', 'all');
export const seesStock = access => atLeast(access, 'uniforms', 'all');

// ---- the item form ----
export function formStart() {
  return { name: '', category: '', supplier_code: '', price: '', notes: '', available_types: [], min_months: '', qty_per_period: '', period_months: '12', active: true, stocked: true, self_serve: false, variants: [] };
}
export function formOf(item) {
  return { name: item.name || '', category: item.category || '', supplier_code: item.supplier_code || '', price: dollars(item.price_cents), notes: item.notes || '', available_types: [...(item.available_types || [])],
    min_months: item.min_months ? String(item.min_months) : '', qty_per_period: item.qty_per_period ? String(item.qty_per_period) : '', period_months: String(item.period_months || 12), active: item.active !== 0 && item.active !== false, stocked: isStocked(item), self_serve: isSelfServe(item),
    variants: (item.variants || []).map(v => ({ id: v.id, colour: v.colour || '', size: v.size || '', reorder_level: String(v.reorder_level ?? 0), active: v.active !== 0 && v.active !== false })) };
}
// What the form sends.
export function itemDraft(form) {
  return { name: form.name, category: form.category, supplier_code: form.supplier_code, price: form.price, notes: form.notes, available_types: form.available_types, min_months: form.min_months, qty_per_period: form.qty_per_period,
    period_months: form.qty_per_period ? form.period_months : '', active: !!form.active, stocked: !!form.stocked, self_serve: !!form.self_serve, variants: (form.variants || []).map(v => ({ id: v.id || undefined, colour: v.colour, size: v.size, reorder_level: v.reorder_level, active: !!v.active })) };
}
export const formProblem = form => cleanItem(itemDraft(form)).error || '';
// New variants for each size, for a colour (one blank colour for an item that has none), skipping the ones already there.
export function addVariants(variants, colour, sizes, reorder = 0) {
  const have = new Set((variants || []).map(sameKey));
  const out = [...(variants || [])];
  for (const size of sizes.length ? sizes : ['']) {
    const v = { id: undefined, colour: clip(colour, COLOUR_MAX), size: clip(size, SIZE_MAX), reorder_level: String(reorder), active: true };
    if (!have.has(sameKey(v))) { have.add(sameKey(v)); out.push(v); }
  }
  return out;
}
// One line of rules in words, for the catalogue's row: "Plumbers only · after 3 months · 2 a year".
export function rulesWords(item, typeNames = {}) {
  const parts = [];
  if ((item?.available_types || []).length) parts.push(`${item.available_types.map(id => typeNames[id] || 'one type').join(', ')} only`);
  if (item?.min_months > 0) parts.push(`after ${plural(item.min_months, 'month')}`);
  if (item?.qty_per_period > 0) parts.push(`${item.qty_per_period} each ${item.period_months === 12 ? 'year' : periodWords(item.period_months)}`);
  if (isSelfServe(item) && isStocked(item)) parts.push('staff can take it');
  return parts.join(' · ');
}
// A person's holdings as lines of words: "2 × Polo · Orange.Ash · XL".
export const holdingWords = h => `${h.qty} × ${lineLabel(h)}`;
// One issue as a line: "Thu 3 Dec: 2 × Polo ..., 1 × Cap".
export const issueLines = issue => (issue?.lines || []).map(holdingWords);


// ---- requests (5 Dec 2026) ----
// A person asks for uniform and says why. A request in the item's rules goes to the office; asking outside them (the service period, the quantity) makes it an exception, which goes to the
// person's manager with the reasons and the person's own words. An item that is not offered to the person's kind of employee is not shown to them and cannot be asked for (the storeperson can
// still give it out with a reason). Once approved, a request is ready when the shelf covers it, on order when an open order does, and waiting for stock otherwise.
export const REQUEST_REASONS = [['new_starter', 'New starter'], ['replacement', 'Replacement'], ['additional', 'Additional']];
export const reasonWords = r => (REQUEST_REASONS.find(x => x[0] === r) || ['', ''])[1];
export const MAX_REQUEST_LINES = 20;
export const MAX_REQUEST_QTY = 20;
export const REQUEST_NOTE_MAX = 300;
export const REQUEST_STATUSES = ['pending', 'exception', 'approved', 'issued', 'declined', 'cancelled'];
// What a request sent from the form looks like once cleaned: { values: { reason, note, exception_note, lines, ref } } or { error }.
export function cleanRequest(body) {
  const ref = cleanRef(body?.client_ref);
  if (ref === false) return { error: 'client_ref must be 8 to 64 letters, digits, - or _' };
  const reason = two(body?.reason);
  if (!REQUEST_REASONS.some(r => r[0] === reason)) return { error: 'say why you need it: a new starter, a replacement or an additional one' };
  const l = cleanLines(body?.lines, { max: MAX_REQUEST_LINES }); if (l.error) return l;
  if (l.lines.some(x => x.qty > MAX_REQUEST_QTY)) return { error: `Ask for up to ${MAX_REQUEST_QTY} of one item at a time` };
  return { values: { reason, note: clip(body?.note, REQUEST_NOTE_MAX) || null, exception_note: clip(body?.exception_note, REQUEST_NOTE_MAX) || null,
    lines: l.lines.map(({ variant_id, qty }) => ({ variant_id, qty })), ref } };
}
// What a person sends to take uniform from the stockroom themselves: { values: { lines, ref } } or { error }. As a request: up to MAX_REQUEST_LINES lines, MAX_REQUEST_QTY of one item.
export function cleanTake(body) {
  const ref = cleanRef(body?.client_ref);
  if (ref === false) return { error: 'client_ref must be 8 to 64 letters, digits, - or _' };
  const l = cleanLines(body?.lines, { max: MAX_REQUEST_LINES }); if (l.error) return l;
  if (l.lines.some(x => x.qty > MAX_REQUEST_QTY)) return { error: `Take up to ${MAX_REQUEST_QTY} of one item at a time` };
  return { values: { lines: l.lines.map(({ variant_id, qty }) => ({ variant_id, qty })), ref } };
}
// What is free to take: the shelf less what is already set aside for approved requests (an approved request comes before someone walking up to the shelf).
export const freeOnShelf = (onHand, setAside) => Math.max(0, (Number(onHand) || 0) - (Number(setAside) || 0));
// The lines of a take that are not for taking: an item that is not marked to be taken, one that is kept in no stock, or one that is gone. `items` by item id, `variants` by variant id ({ item_id }).
export const notTakeable = (lines, variants, items) => (lines || []).filter(l => { const it = items?.[variants?.[l.variant_id]?.item_id]; return !it || !isSelfServe(it) || !isStocked(it); });
// Where a take stands, from the item's rules for this person: 'ok', or 'ask' when it is outside the service period or the quantity (a request to their manager is the way), or 'blocked'.
export const takeVerdict = rules => (rules.blocked.length ? 'blocked' : rules.soft.length ? 'ask' : 'ok');
// A decision on a request: { values: { decision: 'approve' | 'decline', note } }. Declining says why.
export function cleanDecision(body) {
  const decision = two(body?.decision);
  if (decision !== 'approve' && decision !== 'decline') return { error: 'say whether to approve or decline it' };
  const note = clip(body?.note, REQUEST_NOTE_MAX) || null;
  if (decision === 'decline' && !note) return { error: 'say why it is being declined' };
  return { values: { decision, note } };
}
// The item's rules the way a request sees them: not offered to the person's kind of employee is a block; the service period and the quantity are soft (they make it an exception).
// Same inputs as issueWarnings; pass { you: true } to word them to the person asking.
export function requestRules(lines, variants, items, person, usedByItem, today, opts = {}) {
  const all = issueWarnings(lines, variants, items, person, usedByItem, today, opts);
  return { blocked: all.filter(w => w.code === 'type'), soft: all.filter(w => w.code !== 'type') };
}
// Whether an item is offered to this person's kind of employee (no list means everyone).
export const offeredTo = (item, person) => !(item?.available_types || []).length || (item.available_types || []).includes(person?.employee_type_id);

// Where an approved request has got to, line by line. `lines` are oldest request first ({ id, variant_id, outstanding, stocked }); `stock` is what is on the shelf by variant, `ordered` what is
// still to arrive on open orders by variant (stocked items), `orderedFor` what is still to arrive for a request line (an item bought when asked). Returns { [line id]: state }: 'ready' (the shelf
// covers it), 'on_order' (the shelf and the open orders together cover it), 'to_order' (it needs ordering) or 'issued' (nothing outstanding). An older request is served first.
export function lineStates(lines, { stock = {}, ordered = {}, orderedFor = {} } = {}) {
  const shelf = { ...stock }, coming = { ...ordered }, out = {};
  for (const l of lines || []) {
    const need = Number(l.outstanding) || 0;
    if (need <= 0) { out[l.id] = 'issued'; continue; }
    if (!isStocked(l)) { out[l.id] = (Number(orderedFor[l.id]) || 0) >= need ? 'on_order' : 'to_order'; continue; }
    const have = Math.max(0, Number(shelf[l.variant_id]) || 0), due = Math.max(0, Number(coming[l.variant_id]) || 0);
    if (have >= need) { shelf[l.variant_id] = have - need; out[l.id] = 'ready'; }
    else if (have + due >= need) { shelf[l.variant_id] = 0; coming[l.variant_id] = due - (need - have); out[l.id] = 'on_order'; }
    else out[l.id] = 'to_order';
  }
  return out;
}
export const REQUEST_STAGE_WORDS = { office: 'Waiting for the office', manager: 'Waiting for the manager', ready: 'Ready to collect', on_order: 'On order', waiting: 'Waiting for stock',
  issued: 'Given out', declined: 'Declined', cancelled: 'Cancelled' };
export const REQUEST_STAGE_TONE = { office: 'info', manager: 'info', ready: 'ok', on_order: 'info', waiting: 'warn', issued: 'ok', declined: 'danger', cancelled: 'neutral' };
// The one word-and-colour a request carries: from its status and, once approved, its lines ({ qty, qty_issued, state }).
export function requestStage(status, lines) {
  if (status === 'pending') return 'office';
  if (status === 'exception') return 'manager';
  if (status !== 'approved') return status;
  const open = (lines || []).filter(l => Number(l.qty) > Number(l.qty_issued || 0));
  if (!open.length) return 'issued';
  if (open.every(l => l.state === 'ready')) return 'ready';
  if (open.every(l => l.state === 'ready' || l.state === 'on_order')) return 'on_order';
  return 'waiting';
}
// Where one line of an approved request is, in words and colour.
export const LINE_STATE_WORDS = { ready: 'On the shelf', on_order: 'On order', to_order: 'To be ordered', issued: 'Given out' };
export const LINE_STATE_TONE = { ready: 'ok', on_order: 'info', to_order: 'warn', issued: 'ok' };
// What is still to be given out on a line.
export const outstanding = l => Math.max(0, Number(l?.qty || 0) - Number(l?.qty_issued || 0));
// Whether the person may take their own request back: before it has been decided, or once approved with nothing given out yet (and nothing on an order: the Worker checks that).
export const canCancelRequest = r => r?.status === 'pending' || r?.status === 'exception' || (r?.status === 'approved' && !(r.lines || []).some(l => Number(l.qty_issued) > 0));
// The lines of a request in words: "2 × Polo shirt · Orange · L".
export const requestLines = r => (r?.lines || []).map(l => `${l.qty} × ${lineLabel(l)}`);

// ---- the To order list and orders ----
// How many to order of a colour and size kept in stock: enough to cover what approved requests are waiting for and, where a reorder level is set, to bring the shelf back above it.
// Counts what is already on order. 0 when nothing is needed. The office changes the number before it is ordered.
export function suggestOrder({ onHand = 0, onOrder = 0, waiting = 0, reorderLevel = 0 } = {}) {
  const free = (Number(onHand) || 0) + (Number(onOrder) || 0) - (Number(waiting) || 0);
  const target = Number(reorderLevel) > 0 ? Number(reorderLevel) + 1 : 0;
  return free < target ? target - free : 0;
}
export const ORDER_REF_MAX = 60;
export const ORDER_SUPPLIER_MAX = 80;
export const MAX_ORDER_LINES = 40;
export const ORDER_WORDS = { open: 'On order', received: 'Received', closed: 'Closed short', cancelled: 'Cancelled' };
export const ORDER_TONE = { open: 'info', received: 'ok', closed: 'neutral', cancelled: 'neutral' };
// An order as the office placed it with the supplier: the supplier's own order number (typed by hand), and what was ordered. A line for an item that is bought when asked names the request
// line it is for (request_line_id), so what arrives goes straight to that person; any other line names none. { values: { reference, supplier, note, lines, ref } } or { error }.
export function cleanOrder(body) {
  const ref = cleanRef(body?.client_ref);
  if (ref === false) return { error: 'client_ref must be 8 to 64 letters, digits, - or _' };
  const list = body?.lines;
  if (!Array.isArray(list) || !list.length) return { error: 'choose at least one item to order' };
  if (list.length > MAX_ORDER_LINES) return { error: `Up to ${MAX_ORDER_LINES} lines on one order` };
  const by = new Map(), lines = [];
  for (const l of list) {
    const variant_id = two(l?.variant_id), request_line_id = two(l?.request_line_id) || null, q = int(l?.qty);
    if (!variant_id) return { error: 'choose the item for every line' };
    if (q === null || q < 1 || q > MAX_QTY) return { error: `The quantity is a whole number from 1 to ${MAX_QTY}` };
    const key = `${variant_id}\n${request_line_id || ''}`;
    if (by.has(key)) { if (request_line_id) return { error: 'a request is on the order once' }; by.get(key).qty += q; if (by.get(key).qty > MAX_QTY) return { error: `The quantity is a whole number from 1 to ${MAX_QTY}` }; continue; }
    const line = { variant_id, qty: q, request_line_id };
    by.set(key, line); lines.push(line);
  }
  return { values: { reference: clip(body?.reference, ORDER_REF_MAX) || null, supplier: clip(body?.supplier, ORDER_SUPPLIER_MAX) || null, note: clip(body?.note, REASON_MAX) || null, lines, ref } };
}
// What arrived against an order: { values: { lines: [{ line_id, qty, unit_cost_cents }], reason, ref } } or { error }. A line with no number, or 0, is left out (it has not come yet).
export function cleanOrderReceive(body) {
  const ref = cleanRef(body?.client_ref);
  if (ref === false) return { error: 'client_ref must be 8 to 64 letters, digits, - or _' };
  const list = body?.lines;
  if (!Array.isArray(list) || !list.length) return { error: 'enter how many of each arrived' };
  const seen = new Set(), lines = [];
  for (const l of list) {
    const line_id = two(l?.line_id);
    if (!line_id) return { error: 'choose the line for every count' };
    if (l?.qty === undefined || l?.qty === null || two(l.qty) === '' || Number(l.qty) === 0) continue;
    const q = int(l.qty);
    if (q === null || q < 1 || q > MAX_QTY) return { error: `How many arrived is a whole number from 1 to ${MAX_QTY}` };
    if (seen.has(line_id)) return { error: 'each line is received once at a time' };
    seen.add(line_id);
    let unit_cost_cents = null;
    if (l.unit_cost_cents !== undefined || l.unit_cost !== undefined) {
      const c = l.unit_cost_cents !== undefined ? (l.unit_cost_cents === null || l.unit_cost_cents === '' ? null : int(l.unit_cost_cents)) : moneyCents(l.unit_cost);
      if (c === false || (c !== null && c < 0)) return { error: 'the cost is a sum of money, such as 46.00' };
      unit_cost_cents = c;
    }
    lines.push({ line_id, qty: q, unit_cost_cents });
  }
  if (!lines.length) return { error: 'enter how many of each arrived' };
  return { values: { lines, reason: clip(body?.reason, REASON_MAX) || null, ref } };
}
// What is still to arrive on an order line, and on a whole order.
export const lineOutstanding = l => Math.max(0, Number(l?.qty_ordered || 0) - Number(l?.qty_received || 0));
export const orderOutstanding = o => (o?.lines || []).reduce((n, l) => n + lineOutstanding(l), 0);
// One line of the To order list or an order as text to paste into the supplier's order page: "2 × Polo shirt · Orange · L" (and who it is for, when it is bought for one person).
export const orderText = lines => (lines || []).map(l => `${l.qty ?? l.qty_ordered} × ${lineLabel(l)}${l.for_name ? ` (for ${l.for_name})` : ''}`).join('\n');
