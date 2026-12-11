// Tests what Home's Booked today reads and sends (src/lib/bookings-core.ts): `node scripts/test-bookings.mjs` (Node 22.18+, which runs TypeScript as it is). The rules of a booking
// (what makes the day, what its person may do, how it reads) are the web app's own (shared/booking-core.js, tested in AccurateHR); this is the app's wiring of them: the day's read,
// who is shown what, Mark done through the outbox with no signal (shown as waiting, sent once, a refusal shown in the Worker's words), one session never seeing another's, Start
// going through the same safety checks as a scheduled job's, and what the card does and does not use.
import { readFileSync } from 'node:fs';
import { createOffline } from '../src/lib/offline-core.ts';
import { bookedToday, bookingJobKeys, bookingMay, bookingsPath, doneDraft, keysOfPath, mergeKeys, SAFETY_KEYS_MAX, startRowOf } from '../src/lib/bookings-core.ts';
import { describe } from '../shared/offline-queue.js';
import { bookingTitle, timeSpan } from '../shared/booking-core.js';
import { startGate, safetyJobKeys } from '../shared/job-checks.js';

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };
function memory() {
  const m = new Map();
  return { m, getItemSync: k => (m.has(k) ? m.get(k) : null), setItemSync: (k, v) => { m.set(k, v); }, removeItemSync: k => m.delete(k), getAllKeysSync: () => [...m.keys()] };
}
function harness() {
  const sent = []; let online = true, reply = async () => ({ ok: true });
  const off = createOffline({ store: memory(), isOnline: () => online, send: async e => { if (!online) throw new Error('no signal'); sent.push(e); return reply(e); } });
  return { off, sent, online: v => { online = v; }, reply: fn => { reply = fn; } };
}
const A = 'aaaaaaaaaaaaaaaa', B = 'bbbbbbbbbbbbbbbb';
const today = '2026-12-11', me = 'emp';
const grant = (scope, edit = false) => ({ scope, edit, approve: false });
const access = { takes_bookings: grant('all') };
const bk = (id, extra = {}) => ({ id, employee_id: me, title: null, starts_at: `${today}T09:00`, duration_mins: 60, company_id: 'c1', job_id: null, site_name: 'Kolbe', address: '1 High St', customer_name: null,
  contact_name: 'Jo', contact_phone: '0400 000 000', contact_email: null, notes: null, status: 'booked', decision_note: null, created_by: me, employee_name: 'Em Ployee', job_name: null,
  job_display_name: null, pm_name: null, previous_start: null, type_name: null, people: [], visit_notes: null, ...extra });
const ids = list => list.map(r => r.id).join();
// The day as GET /bookings/mine sends it: a job booking at 9, one with no job at 11, one finished at 8, one for someone else I am attending, one postponed, one tomorrow, one for someone else.
const rows = [
  bk('b1', { job_id: '4521', job_name: 'Estia' }),
  bk('b2', { starts_at: `${today}T11:00`, title: 'Measure-up' }),
  bk('b0', { starts_at: `${today}T08:00`, status: 'done' }),
  bk('b3', { starts_at: `${today}T13:00`, employee_id: 'other', employee_name: 'Sam', people: [{ id: me, name: 'Em Ployee' }] }),
  bk('b4', { starts_at: `${today}T14:00`, status: 'postponed' }),
  bk('b5', { starts_at: '2026-12-12T09:00' }),
  bk('b6', { starts_at: `${today}T15:00`, employee_id: 'other', employee_name: 'Sam', people: [] }),
];
const data = { from: today, to: today, me, takes: true, rows };

console.log('-- what is read');
check(bookingsPath(today) === '/bookings/mine?from=2026-12-11&to=2026-12-11', 'it reads the person’s own day, today to today');

console.log('\n-- the day');
let v = bookedToday(data, [], today);
check(ids(v) === 'b1,b2,b3,b0', 'what is on the calendar today for the person or as an attendee: what is left comes first in time order, then what is done');
check(!ids(v).includes('b4') && !ids(v).includes('b5') && !ids(v).includes('b6'), 'a postponed one, one for another day and one for someone else (not attended) are not in it');
check(bookedToday(undefined, [], today).length === 0 && bookedToday({ ...data, rows: [] }, [], today).length === 0, 'nothing read yet, or nothing booked, is an empty day (and the card shows nothing)');
check(v[0].waiting === null && v[0].failed === null && timeSpan(v[0]) === '9:00 am to 10:00 am' && bookingTitle(v[0]) === 'Kolbe' && bookingTitle(v[1]) === 'Measure-up', 'each says its time, and is named by its title, else its site');

console.log('\n-- what the person may do');
const may = Object.fromEntries(v.map(r => [r.id, bookingMay(r, me, access)]));
check(may.b1.start && may.b1.done && may.b1.mine, 'their own booking at a job can be started or marked done');
check(!may.b2.start && may.b2.done, 'one with no job can be marked done but has nothing to start');
check(!may.b3.mine && !may.b3.start && !may.b3.done, 'one they are only attending is theirs to look at: no Start and no Done');
check(!may.b0.start && !may.b0.done, 'one already done offers neither');
check(bookingMay(v[0], me, undefined).start === true, 'a person who is booked needs no grant of their own to read it, start it or say it is done');

console.log('\n-- Start goes through the same checks');
check(JSON.stringify(startRowOf(rows[0])) === '{"company_id":"c1","job_id":"4521","job_name":"Estia"}' && startRowOf(bk('x', { job_id: '9', job_display_name: 'Shown' })).job_name === 'Shown', 'a booking’s job is given to Start as a scheduled job’s row is');
check(bookingJobKeys(v.filter(r => bookingMay(r, me, access).start)).join() === 'c1:4521' && bookingJobKeys([bk('y', { job_id: '5', company_id: null })]).length === 0, 'its job is asked about with the schedule’s (never one the route cannot take)');
check(mergeKeys('c1:1,c1:2', ['c1:2', 'c1:4521']) === 'c1:1,c1:2,c1:4521' && mergeKeys('', ['c1:4521']) === 'c1:4521' && mergeKeys('c1:1', []) === 'c1:1', 'the keys are read once each');
check(mergeKeys(Array.from({ length: 25 }, (_, i) => `c:${i}`).join(','), ['c:99']).split(',').length === SAFETY_KEYS_MAX && SAFETY_KEYS_MAX === 20, 'and never more than the route takes');
check(safetyJobKeys([{ company_id: 'c1', job_id: '7', work_date: today }], null, today, '2026-12-12') === 'c1:7', 'the schedule’s own keys are unchanged');
check(keysOfPath('/job-safety/for-jobs?jobs=c1:1,c1:4521') .join() === 'c1:1,c1:4521' && keysOfPath(null).length === 0 && keysOfPath('/other').length === 0, 'which jobs a read was made for is told from its path');
// A held checklist or an unsigned statement holds a booking’s Start as it holds a scheduled job’s: it is the same startGate.
const ref = { company_id: 'c1', job_id: '4521', label: '#4521 Estia' };
const swms = [{ id: 's1', title: 'Working at height', version: 1, signed: false }];
check(startGate({ job: ref, swms, lists: [], queued: [], today }).ready === false && startGate({ job: ref, swms: [{ ...swms[0], signed: true }], lists: [], queued: [], today }).ready === true, 'an unsigned statement holds Start until it is signed');

console.log('\n-- Mark done with the outbox');
let h = harness(); h.off.setSession(A); h.online(false);
const done = await h.off.submit(doneDraft(rows[1]));
const entry = h.off.entries()[0];
check(done.outcome === 'pending' && entry.kind === 'booking' && entry.method === 'POST' && entry.path === '/bookings/b2/done' && h.off.pending() === 1 && h.sent.length === 0, 'with no signal Mark done waits on the phone');
check(/^[A-Za-z0-9_-]{8,64}$/.test(entry.body.client_ref) && entry.body.client_ref === entry.id, 'and carries a reference the Worker uses to take it only once');
v = bookedToday(data, h.off.entries(), today);
const b2 = v.find(r => r.id === 'b2');
check(b2.status === 'done' && b2.waiting === 'done' && ids(v) === 'b1,b3,b0,b2' && !bookingMay(b2, me, access).done, 'it shows as done at once, says it is waiting to send, and offers nothing more to press');
check(describe(entry) === 'Mark “Measure-up” done', 'the list of what is waiting says what it is');
check((await h.off.replay()).stopped === 'network' && h.off.pending() === 1, 'trying to send with no signal keeps it');
h.online(true);
let r = await h.off.replay();
check(r.sent.length === 1 && h.sent.length === 1 && h.sent[0].path === '/bookings/b2/done' && h.sent[0].body.client_ref === entry.body.client_ref && h.off.pending() === 0 && (await h.off.replay()) === null, 'when the signal returns it is sent once, with the same reference, and nothing is left');
v = bookedToday({ ...data, rows: rows.map(x => (x.id === 'b2' ? { ...x, status: 'done' } : x)) }, h.off.entries(), today);
check(v.find(x => x.id === 'b2').waiting === null && v.find(x => x.id === 'b2').failed === null, 'and once the Worker says so it is done and no longer waiting');

h = harness(); h.off.setSession(A);
r = await h.off.submit(doneDraft(rows[0]));
check(r.outcome === 'sent' && h.sent.length === 1 && h.sent[0].path === '/bookings/b1/done' && h.off.entries().length === 0, 'with signal it goes at once and nothing waits');

console.log('\n-- a refusal');
h = harness(); h.off.setSession(A); h.online(false);
await h.off.submit(doneDraft(rows[1]));
h.online(true);
h.reply(async () => { const e = new Error('that booking was cancelled'); e.status = 409; throw e; });
r = await h.off.replay();
const failed = h.off.entries()[0];
v = bookedToday(data, h.off.entries(), today);
check(r.failed === 1 && failed.status === 'failed' && v.some(x => x.id === 'b2' && x.failed === 'that booking was cancelled' && x.waiting === null && x.status === 'booked'), 'one the Worker refuses later stays in the day as it was, with the Worker’s words on it');
check(describe(failed) === 'Mark “Measure-up” done' && h.off.retry(failed.id) && h.off.discard(failed.id) && bookedToday(data, h.off.entries(), today).every(x => x.failed === null), 'and the list of what could not be sent can try it again or throw it away');
h = harness(); h.off.setSession(A);
h.reply(async () => { const e = new Error('that booking was just changed by someone else'); e.status = 409; throw e; });
const refused = await h.off.submit(doneDraft(rows[1])).then(() => null, e => e);
check(refused?.status === 409 && /changed by someone else/.test(refused.message) && h.off.entries().length === 0, 'one refused on the first send is shown in the Worker’s words and not kept');

console.log('\n-- one session at a time');
h = harness(); h.off.setSession(A); h.online(false);
await h.off.submit(doneDraft(rows[1]));
h.off.remember(bookingsPath(today), data);
check(h.off.recall(bookingsPath(today)).json.rows.length === rows.length, 'the day is kept for reading with no signal, for the session that read it');
h.off.setSession(B);
v = bookedToday(data, h.off.entries(), today);
check(h.off.recall(bookingsPath(today)) === null && h.off.entries().length === 0 && ids(v) === 'b1,b2,b3,b0' && v.every(x => x.waiting === null), 'another session sees none of it: not the kept day, and not a Mark done waiting for someone else');
h.online(true);
check((await h.off.replay()) === null && h.sent.length === 0, '...and never sends the first person’s Mark done as its own');
h.off.forgetAll();
check(h.off.recall(bookingsPath(today)) === null && h.off.pending() === 0, 'signing out forgets the day and what was waiting');

console.log('\n-- the card');
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const card = read('../src/bookings.tsx'), hook = read('../src/lib/use-bookings.ts'), home = read('../src/app/(tabs)/index.tsx'), core = read('../src/lib/bookings-core.ts');
const code = text => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
check(/useRead<MyBookings>\(bookingsPath\(/.test(hook), 'it reads the one path, the person’s own day');
check(/offline\.submit\(doneDraft\(/.test(hook) && !/\bapi\(/.test(code(hook)) && !/\bapi\b/.test(code(card)), 'Mark done goes through the outbox, never straight to the Worker');
check(!/job-cards|clock-on|startStep|offline\.submit/.test(code(card)), 'the card never clocks anyone on itself: Start is the one Home gives it');
check(/startParts\(startRowOf\(b\), false\)/.test(home) && /startParts\(r, tomorrow\)/.test(home) && (home.match(/startStep\(/g) || []).length === 1 && (home.match(/offline\.submit\(\{ kind: 'clock-on'/g) || []).length === 2,
  'a booking’s Start is built by the same function as a scheduled job’s: the only startStep in Home, with the safety checks beside it');
check(/readKeys\.includes\(key\)/.test(home) && /bookingJobKeys\(/.test(home) && /mergeKeys\(/.test(home), 'its job is read with the schedule’s, and held only once read');
check(home.indexOf('<BookedToday') > home.indexOf('<TodaysTasks') && home.indexOf('<BookedToday') > home.indexOf('failed.map') && home.indexOf('<BookedToday') < home.indexOf('<Heading>Scheduled today'), 'Home shows it after the tasks and what could not be sent, before the jobs');
check(!/new Date\(|Date\.now\(/.test(code(card) + code(hook) + code(core)), 'no date is worked out on its own: the day is the one Home gives it');
check(!/#[0-9A-Fa-f]{3,8}\b|rgba?\(/.test(code(card)), 'no colour is written into the card, so Sunlight mode and Softer colours change it');
check(!/accurate|worksafe|workcover|melbourne|simpro/i.test(code(card) + code(hook) + code(core)), 'no customer’s name, city or regulator in what the card says');
check(!/postpone|visit_notes|'\/bookings\/[^']*'\s*,\s*\{\s*method: 'PUT'/.test(code(hook) + code(card).replace(/hasVisit/g, '')), 'only what the contract lists is used: the day’s read and Mark done (no postpone, move or visit notes)');

console.log(failures ? `\n${failures} failed` : '\nAll booking checks passed');
process.exit(failures ? 1 : 0);
