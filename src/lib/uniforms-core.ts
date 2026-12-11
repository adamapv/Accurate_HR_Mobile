// What My uniforms reads and sends, with nothing from React Native in it so scripts/test-uniforms.mjs can run it in Node. A person sees what they hold and what they have been given
// (GET /uniforms/person), and takes from the stockroom the things the office has marked for staff to take themselves (GET /uniforms/shop, then POST /uniforms/take, which needs signal:
// the shelf has to be live for the last one to go to one person). What a line is called, what makes a take, and which items can be taken are the web Field view's own rules
// (shared/uniform-core.js). Whether a take is inside an item's rules is the Worker's to say: when it is not, it refuses with the words to show (a 409 that says to ask instead), and
// the app shows them as they are rather than working the item's rules out for itself. Only routes and fields in AccurateHR's mobile contract are used (the requests list, asking for
// uniform, taking a request back and confirming receipt are not in it yet, so they stay on the website).
import { cleanTake, isSelfServe, isStocked, lineLabel, MAX_REQUEST_LINES, MAX_REQUEST_QTY, waitingFor } from '../../shared/uniform-core.js';

export const UNIFORM_PATHS = { person: '/uniforms/person', shop: '/uniforms/shop', take: '/uniforms/take' } as const;
export { MAX_REQUEST_LINES, MAX_REQUEST_QTY };

export type Line = { variant_id?: string; qty: number; colour: string | null; size: string | null; item_id?: string; item_name: string; picture?: string | null };
export type Issue = { id: string; created_at: string; method: string | null; note: string | null; issued_by_name: string | null; acknowledged_at: string | null; acknowledged_name: string | null; lines: Line[] };
export type OnPerson = { person: { id: string; name: string; active: number | boolean; employee_type_id: string | null; type_name: string | null }; holdings: (Line & { variant_id: string; item_id: string })[]; issues: Issue[] };
export type Variant = { id: string; colour: string | null; size: string | null; available: number; free: number };
export type Item = { id: string; name: string; category: string | null; stocked: number | boolean; self_serve: number | boolean; picture: string | null; variants: Variant[] };
export type Shop = { person: unknown; items: Item[]; used_by_item: Record<string, number> };

// The image of an item: the Worker sends it only to someone it is offered to, with the person's own session (the Image is given the Bearer header).
export const pictureUri = (base: string, item: string, version: string): string => `${base.replace(/\/+$/, '')}/api/hr/uniforms/picture?item=${encodeURIComponent(item)}&v=${encodeURIComponent(version)}`;

// What was issued to the person and not yet confirmed by them (a take from the stockroom is confirmed already). Confirming is done on the website.
export const waiting = (issues: Issue[] | undefined): Issue[] => waitingFor(issues || []) as Issue[];
// A line in words: "2 × Polo shirt · Orange · L".
export const lineWords = (l: Line): string => `${l.qty} × ${lineLabel(l) as string}`;
export const issueWords = (i: Issue): string => (i.lines || []).map(lineWords).join(', ');
// How an issue came to the person: taken by themselves, or given by someone.
export const issueFrom = (i: Issue): string => (i.method === 'self' ? 'You took these from the stockroom' : i.issued_by_name ? `From ${i.issued_by_name}` : '');

// ---- taking from the stockroom ----
// A colour and size that can be taken now: of an item marked for staff to take, kept in stock, with some free on the shelf.
export type TakeOption = { variant_id: string; item_id: string; item_name: string; label: string; free: number; picture: string | null };
export function takeOptions(shop: Shop | undefined): TakeOption[] {
  return (shop?.items || []).filter(i => isSelfServe(i) as boolean && isStocked(i) as boolean).flatMap(i =>
    (i.variants || []).filter(v => v.free > 0).map(v => ({ variant_id: v.id, item_id: i.id, item_name: i.name, label: lineLabel({ item_name: i.name, colour: v.colour, size: v.size }) as string, free: v.free, picture: i.picture })));
}
export type TakeLine = { key: string; variant_id: string; qty: string };
let seq = 0;
export const newLine = (): TakeLine => ({ key: `l${++seq}`, variant_id: '', qty: '1' });
// A reference for one send: kept until it goes, so a send repeated after a dropped answer is counted once by the Worker, and made fresh when the lines change.
export const makeRef = (): string => `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`.slice(0, 40);
// The same colour and size twice is one line of the two added together; nothing chosen is left out.
export function chosenLines(lines: TakeLine[]): { variant_id: string; qty: number }[] {
  const sum = new Map<string, number>();
  for (const l of lines) { const q = Math.floor(Number(l.qty)); if (l.variant_id && q >= 1) sum.set(l.variant_id, (sum.get(l.variant_id) || 0) + q); }
  return [...sum].map(([variant_id, qty]) => ({ variant_id, qty }));
}
// What to send, or why not (in words to show). `options` are what can be taken now, so one that is gone from the shelf is said before sending.
export function takeBody(lines: TakeLine[], options: TakeOption[], ref: string): { body: { lines: { variant_id: string; qty: number }[]; client_ref: string } } | { error: string } {
  const chosen = chosenLines(lines);
  if (chosen.length === 0) return { error: 'Choose what you are taking.' };
  const free = new Map(options.map(o => [o.variant_id, o]));
  for (const c of chosen) {
    const o = free.get(c.variant_id);
    if (!o) return { error: 'One of those is no longer on the shelf. Choose again.' };
    if (c.qty > o.free) return { error: `There ${o.free === 1 ? 'is' : 'are'} only ${o.free} of ${o.label} free on the shelf.` };
  }
  const body = { lines: chosen, client_ref: ref };
  const said = cleanTake(body) as { error?: string };
  if (said.error) return { error: said.error.charAt(0).toUpperCase() + said.error.slice(1) + (/[.!?]$/.test(said.error) ? '' : '.') };
  return { body };
}
// When the Worker refuses a take it says to ask for it instead; asking is not in the app yet, so the screen says where it is done.
export const ASK_ON_WEBSITE = 'Asking for uniform is done on the AccurateHR website for now.';
export const saysAsk = (message: string | undefined): boolean => /ask for (it|them) instead/i.test(message || '');
