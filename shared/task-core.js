// Tasks' own rules: a task is one thing for a driver to do (pick up a pit, take a fuel cell to a yard), put on a driver's day by the office and ticked off by the driver
// on their phone. The Worker (src/index.mjs), the web app (public/app.js, public/tasks.js) and the phone app (its own repo, Accurate_HR_Mobile, which copies this file)
// all use this one module, so what may be saved, who may do what, how the board's columns fill and what the driver sees are the same everywhere. Logic only: nothing here
// reads the page, storage or the clock.
//
// A truck request (see "a truck request" below) is an ordinary task made by the person in the field: it arrives in To plan with who asked and the day they would like it.
//
// A task is in one of four states. 'todo' (To plan) has no driver and no day; 'planned' has both and is on that driver's day; 'done' was finished (by the driver, or by
// the office on their behalf); 'cancelled' is kept but off every list. A task a driver has not finished stays on their day until it is done: the days before today
// carry over.
import { can, scopeOf } from './access.js';
import { addDays, dayWords, cleanFiles } from './booking-core.js';

export { addDays, dayWords, MAX_FILES } from './booking-core.js';

export const TASK_STATUSES = ['todo', 'planned', 'done', 'cancelled'];
export const STATUS_WORDS = { todo: 'To plan', planned: 'Planned', done: 'Done', cancelled: 'Cancelled' };
export const STATUS_TONE = { todo: 'warn', planned: 'info', done: 'ok', cancelled: 'muted' };
export const TITLE_MAX = 120;
export const NOTES_MAX = 1000;
export const PLACE_MAX = 240;
export const MAX_MOVE = 200;   // the most tasks one move names (a column's whole list)
export const TASK_WORDS = {
  screen: 'Tasks', add: 'New task', toPlan: 'To plan', planned: 'Planned', done: 'Done', doneButton: 'Done', undo: 'Undo', cancel: 'Cancel task', reopen: 'Bring it back', moveTo: 'Move to',
  from: 'Pick up', to: 'Drop off', notes: 'Notes', none: 'No tasks', allDone: 'All done for today. Thank you.', today: 'Today’s tasks', next: 'Next', then: 'Then', late: 'From an earlier day',
  cant: 'I can’t do this', tryAgain: 'Try again', addNote: 'Add a note or photo', sentAll: 'Nothing left on your list. The office knows about the ones you couldn’t do.',
};

const two = s => String(s == null ? '' : s).trim();
const clip = (s, n) => two(s).slice(0, n);
export const ymdOk = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export const statusWord = s => STATUS_WORDS[s] || STATUS_WORDS.todo;
export const taskTitle = row => two(row?.title) || 'Task';

// ---- repeating, and copying a day ----
// A new task on a driver's day can be made again on the same weekday of the next weeks (each its own task, so one can be changed or cancelled alone), and a driver's whole day
// can be copied onto another day or driver. Nothing repeats by itself: there is no standing job to forget about.
export const REPEAT_MAX_WEEKS = 12;
export const REPEAT_CHOICES = [0, 1, 2, 3, 4, 6, 8, 12];
export const repeatWords = n => (n <= 0 ? 'Just this once' : n === 1 ? 'And again next week' : `And again each week for ${n} more weeks`);
// The dates a task made for `date` is made again on: the same weekday, 1 to REPEAT_MAX_WEEKS weeks later. [] for none.
export const repeatDates = (date, weeks) => (ymdOk(date) ? Array.from({ length: Math.max(0, Math.min(REPEAT_MAX_WEEKS, Math.floor(Number(weeks) || 0))) }, (_, i) => addDays(date, 7 * (i + 1))) : []);
// What a copy of a day sends ({ from_assignee_id, from_date, to_assignee_id, to_date }) cleaned: { values } or { error }. A day is never copied onto itself.
export function cleanCopy(body) {
  const b = body || {}, v = { from_assignee_id: two(b.from_assignee_id), from_date: two(b.from_date), to_assignee_id: two(b.to_assignee_id), to_date: two(b.to_date) };
  if (!v.from_assignee_id || !v.to_assignee_id) return { error: 'choose the driver to copy from and the driver to copy to' };
  if (!ymdOk(v.from_date) || !ymdOk(v.to_date)) return { error: 'choose the day to copy from and the day to copy to' };
  if (v.from_assignee_id === v.to_assignee_id && v.from_date === v.to_date) return { error: 'choose another day, or another driver, to copy to' };
  return { values: v };
}

// ---- what a driver says about a task: they could not do it, and a note or photos with Done ----
// A driver who could not do a task (the site was shut) says so with one of these reasons and, if they like, a few words; the task stays on their day, flagged, and whoever made it is told.
// The office puts it back (retry), or moves it to another driver or day. The reasons are big buttons on the phone, so a driver types nothing unless they choose Something else.
export const CANT_REASONS = [['shut', 'The site was shut'], ['nobody', 'Nobody was there'], ['access', 'I couldn’t get in'], ['details', 'The details were wrong'], ['other', 'Something else']];
export const CANT_NOTE_MAX = 300;
export const DONE_NOTE_MAX = 500;
export const cantLabel = code => CANT_REASONS.find(r => r[0] === code)?.[1] || '';
// What a driver sent ({ reason, note }) cleaned: { values: { cant_reason, cant_note } } or { error }. Something else needs a few words.
export function cleanCant(body) {
  const b = body || {}, code = two(b.reason);
  if (!CANT_REASONS.some(r => r[0] === code)) return { error: 'say why it couldn’t be done' };
  const note = clip(b.note, CANT_NOTE_MAX) || null;
  if (code === 'other' && !note) return { error: 'say what happened' };
  return { values: { cant_reason: code, cant_note: note } };
}
// A flagged task in words: "The site was shut: gate chained". '' for one that is not.
export const cantWords = row => (row?.cant_at ? [cantLabel(row.cant_reason), two(row.cant_note)].filter(Boolean).join(': ') : '');
// What a driver adds to a finished task: { values: { done_note, done_files } }. A field not sent keeps what the task had; a file is kept if it is already on the task or was uploaded by the one adding it (`ownPrefix`).
export function cleanDoneNote(body, existing, ownPrefix) {
  const b = body || {}, was = existing || {};
  const done_note = b.done_note === undefined ? (was.done_note ?? null) : (clip(b.done_note, DONE_NOTE_MAX) || null);
  const done_files = b.done_files === undefined ? (was.done_files || []) : cleanFiles(b.done_files, was.done_files || [], ownPrefix);
  return { values: { done_note, done_files } };
}
export const hasNote = row => !!(two(row?.done_note) || (row?.done_files || []).length);
export const filePath = (row, n) => `/tasks/${encodeURIComponent(row.id)}/files/${n}`;

// ---- what may be saved ----
const coord = (v, lo, hi) => { const n = Number(v); return v === null || v === undefined || v === '' || !Number.isFinite(n) || n < lo || n > hi ? null : Math.round(n * 1e6) / 1e6; };
// Cleans a task as sent by the form. Returns { values } or { error }. `existing` is the row being changed: a field not sent keeps what it had. The driver and the day go together:
// both or neither (a task with a driver and no day, or a day and no driver, is not on anyone's day).
export function cleanTask(body, existing = null) {
  const b = body || {}, was = existing || {};
  const pick = (k, n) => (b[k] === undefined ? (was[k] ?? null) : (clip(b[k], n) || null));
  const title = b.title === undefined ? clip(was.title, TITLE_MAX) : clip(b.title, TITLE_MAX);
  if (!title) return { error: 'say what the task is' };
  const assignee_id = b.assignee_id === undefined ? (was.assignee_id ?? null) : (two(b.assignee_id) || null);
  const task_date = b.task_date === undefined ? (was.task_date ?? null) : (two(b.task_date) || null);
  if (!!assignee_id !== !!task_date) return { error: 'choose the driver and the day together, or leave both empty to plan it later' };
  if (task_date && !ymdOk(task_date)) return { error: 'choose a valid day' };
  const from_place = pick('from_place', PLACE_MAX), to_place = pick('to_place', PLACE_MAX);
  // A place keeps its map point only while it is still the place that point was found for.
  const point = (k, place, lo, hi) => (!place ? null : b[k] === undefined ? coord(was[k], lo, hi) : coord(b[k], lo, hi));
  let job_id = b.job_id === undefined ? (was.job_id ?? null) : (two(b.job_id) || null);
  let company_id = b.job_id === undefined && b.company_id === undefined ? (was.company_id ?? null) : (two(b.company_id) || null);
  if (!job_id) { job_id = null; company_id = null; }
  const values = { title, notes: pick('notes', NOTES_MAX), from_place, to_place, assignee_id, task_date, job_id, company_id,
    from_lat: point('from_lat', from_place, -90, 90), from_lng: point('from_lng', from_place, -180, 180), to_lat: point('to_lat', to_place, -90, 90), to_lng: point('to_lng', to_place, -180, 180) };
  return { values };
}
// What a new task opens with: nobody and no day yet, or the driver and day of the cell it was started in.
export function formStart({ assignee_id = '', task_date = '' } = {}) {
  return { title: '', notes: '', from_place: '', from_lat: null, from_lng: null, to_place: '', to_lat: null, to_lng: null, job_key: '', assignee_id, task_date, repeat_weeks: 0 };
}
export function formOf(row) {
  return { title: row.title || '', notes: row.notes || '', from_place: row.from_place || '', from_lat: row.from_lat ?? null, from_lng: row.from_lng ?? null,
    to_place: row.to_place || '', to_lat: row.to_lat ?? null, to_lng: row.to_lng ?? null, job_key: row.job_id ? `${row.company_id || ''}:${row.job_id}` : '',
    assignee_id: row.assignee_id || '', task_date: row.task_date || '' };
}
// What the form sends.
export function taskDraft(form) {
  const cut = String(form.job_key || '').indexOf(':');
  const company_id = cut > 0 ? form.job_key.slice(0, cut) : '', job_id = cut > 0 ? form.job_key.slice(cut + 1) : '';
  return { title: form.title, notes: form.notes, from_place: form.from_place, from_lat: form.from_lat, from_lng: form.from_lng, to_place: form.to_place, to_lat: form.to_lat, to_lng: form.to_lng,
    company_id, job_id, assignee_id: form.assignee_id || '', task_date: form.task_date || '', repeat_weeks: form.assignee_id && form.task_date ? Number(form.repeat_weeks) || 0 : 0 };
}
export const formProblem = form => cleanTask(taskDraft(form)).error || '';

// ---- a truck request: a task made by the person in the field ----
// Someone on a job who needs a truck (a pick up, a drop off) asks for one from the Field view (the Truck requests area). It is an ordinary task that arrives in To plan, with who
// asked (requested_by) and the day they would like it (wanted_on); the job's project manager is told and puts it on a driver's day, the way any task is planned. The requester never
// picks a driver or a day. The form opens on the job they are scheduled on, which one tap loads: the job, and its site address as the drop off.
export const REQUEST_WORDS = {
  screen: 'Truck requests', button: 'Request a truck', title: 'Request a truck', load: 'Load job info for', tomorrow: 'Tomorrow', noJob: 'Nothing is published for you today. Choose the job below, or leave it blank.',
  loaded: 'Loaded', what: 'What needs moving?', whatHint: 'e.g. Pick up 20m of 100mm pipe', from: 'Pick up from', to: 'Drop off at', swap: 'Swap pick up and drop off', job: 'Job', wanted: 'When do you need it?',
  wantedHint: 'Optional', notes: 'Notes', notesHint: 'A time, a gate code, who to ask for', send: 'Send request', sending: 'Sending…', mine: 'My requests', noMine: 'You have not asked for a truck yet.',
  cancel: 'Cancel request', cancelled: 'Request cancelled', wanted_on: 'Wanted', by: 'Requested by', needsSignal: 'Needs signal: nothing has been sent. Your request is still here, try again when you have signal.',
};
export const sentWords = told => (told?.pm ? `Sent. ${told.pm} has been told.` : told?.count > 0 ? 'Sent. The office has been told.' : 'Sent. It is on the list to plan.');
export const canRequestTruck = access => can(access, 'truck_requests');
// What a request sends ({ title, notes, from_place, to_place, their map points, company_id, job_id, wanted_on, client_ref }) cleaned: { values } or { error }. `today` is the company's
// day: a request is never for a day that has gone. The driver and the day stay empty (the office plans it), and client_ref (8 to 64 characters) makes a send repeated after a lost
// answer count once.
export function cleanRequest(body, today) {
  const b = body || {};
  const wanted_on = two(b.wanted_on) || null;
  if (wanted_on && !ymdOk(wanted_on)) return { error: 'choose a valid day' };
  if (wanted_on && ymdOk(today) && wanted_on < today) return { error: 'choose today or a later day' };
  const input = cleanTask({ title: b.title, notes: b.notes, from_place: b.from_place, from_lat: b.from_lat, from_lng: b.from_lng, to_place: b.to_place, to_lat: b.to_lat, to_lng: b.to_lng,
    job_id: b.job_id, company_id: b.company_id });
  if (input.error) return { error: 'say what needs moving' };
  const ref = two(b.client_ref), client_ref = /^[A-Za-z0-9_-]{8,64}$/.test(ref) ? ref : null;
  return { values: { ...input.values, assignee_id: null, task_date: null, wanted_on, client_ref } };
}
export const requestStart = () => ({ title: '', notes: '', from_place: '', from_lat: null, from_lng: null, to_place: '', to_lat: null, to_lng: null, job_key: '', job_addr: '', wanted_on: '', client_ref: '' });
// What the form sends.
export function requestDraft(form) {
  const cut = String(form.job_key || '').indexOf(':');
  const company_id = cut > 0 ? form.job_key.slice(0, cut) : '', job_id = cut > 0 ? form.job_key.slice(cut + 1) : '';
  return { title: form.title, notes: form.notes, from_place: form.from_place, from_lat: form.from_lat, from_lng: form.from_lng, to_place: form.to_place, to_lat: form.to_lat, to_lng: form.to_lng,
    company_id, job_id, wanted_on: form.wanted_on || '', client_ref: form.client_ref || '' };
}
export const requestProblem = (form, today) => cleanRequest(requestDraft(form), today).error || '';
// The jobs the person is scheduled on that the form can load: today's (a job once, an activity never), or else tomorrow's when nothing is published for today.
// → { when: 'today' | 'tomorrow' | 'none', rows } where a row is a schedule row as GET /schedule/mine gives it.
export function loadableJobs(schedule, today) {
  const on = date => (schedule || []).filter(r => r.job_id && !r.activity && r.work_date === date).filter((r, i, all) => all.findIndex(x => x.company_id === r.company_id && x.job_id === r.job_id) === i);
  const now = on(today);
  if (now.length) return { when: 'today', rows: now };
  const next = ymdOk(today) ? on(addDays(today, 1)) : [];
  return next.length ? { when: 'tomorrow', rows: next } : { when: 'none', rows: [] };
}
export const loadText = r => `#${r.job_id}${r.job_name ? ` ${r.job_name}` : ''}`;
// The form once a job has been loaded: the job, and its site address as the drop off (the usual case: bring something to site). The address goes where the last loaded one sat (it may
// have been swapped), else into a drop off that is still empty; a pick up or drop off the person typed is never replaced. `row` needs site_address (and its map point) to fill one.
export function fillFromJob(form, row) {
  const next = { ...form, job_key: `${row.company_id || ''}:${row.job_id}` };
  const addr = clip(row.site_address, PLACE_MAX);
  if (!addr) return next;
  const was = two(form.job_addr);
  const box = was && two(form.to_place) === was ? 'to' : was && two(form.from_place) === was ? 'from' : !two(form.to_place) ? 'to' : null;
  if (!box) return next;
  next[`${box}_place`] = addr; next[`${box}_lat`] = coord(row.site_lat, -90, 90); next[`${box}_lng`] = coord(row.site_lng, -180, 180); next.job_addr = addr;
  return next;
}
// What a picked address goes into a pick up or drop off box as: the street and the suburb.
export const placeOf = a => [a?.address_line1, a?.suburb].filter(Boolean).join(', ');
// Pick up and drop off the other way round (take something away from the job instead of bringing it).
export const swapPlaces = form => ({ ...form, from_place: form.to_place, from_lat: form.to_lat, from_lng: form.to_lng, to_place: form.from_place, to_lat: form.from_lat, to_lng: form.from_lng });
// A request as its requester reads it: where it is up to, in words.
export function requestStatusWords(row) {
  const s = row?.status;
  if (s === 'done') return 'Done';
  if (s === 'cancelled') return 'Cancelled';
  if (s === 'planned') return row.cant_at ? `Couldn’t be done${cantWords(row) ? `: ${cantWords(row)}` : ''}` : `Planned${ymdOk(row.task_date) ? ` for ${dayWords(row.task_date)}` : ''}`;
  return 'Waiting to be planned';
}
export const requestTone = row => (row?.status === 'planned' && row.cant_at ? 'warn' : STATUS_TONE[row?.status] || 'warn');
// Only the requester may take a request back, and only while nobody has put it on a driver's day.
export const requestCancellable = row => row?.status === 'todo';
// The first line of what the project manager is told: who asked and which job.
export const requestNoteTitle = row => `Truck wanted: ${taskTitle(row)}`;
export function requestNoteBody({ who, job, row }) {
  const lines = [[who, job ? `for ${job}` : ''].filter(Boolean).join(' '), ymdOk(row.wanted_on) ? `Wanted ${dayWords(row.wanted_on)}` : '', [two(row.from_place), two(row.to_place)].filter(Boolean).join(' to ')];
  return lines.filter(Boolean).join('. ');
}

// ---- who may do what ----
// What `me` may do to a task with these grants. Whoever plans tasks (the Tasks area at Everyone with Can plan) may change, move, finish, cancel and bring back any task.
// A driver (the area at Their own) may finish and undo only their own task, and only on a day that has been published to them (row.published is false before it is).
export function taskActions(row, me, access) {
  const plans = !!row && can(access, 'tasks', 'edit') && scopeOf(access, 'tasks') === 'all';
  const mine = !!row && !!me && row.assignee_id === me && can(access, 'tasks') && row.published !== false && row.published !== 0;
  const s = row?.status, open = s === 'todo' || s === 'planned', flagged = !!row?.cant_at;
  return {
    edit: plans && open,
    move: plans && (open || s === 'done'),   // dragging a finished task out of Done brings it back
    done: open && (plans || (mine && s === 'planned')),
    cant: mine && s === 'planned' && !flagged,   // only the driver says they could not do it
    retry: s === 'planned' && flagged && (plans || mine),   // the driver tries again, or the office puts it back on their list
    reopen: (s === 'done' && (plans || mine)) || (s === 'cancelled' && plans),
    cancel: plans && open,
    note: s === 'done' && (plans || mine),   // a note or photos with a finished task
  };
}
export const canPlan = access => can(access, 'tasks', 'edit') && scopeOf(access, 'tasks') === 'all';
export const takesTasks = access => can(access, 'takes_tasks');

// ---- the board: To plan, a column for each driver, Done ----
export const orderOf = (a, b) => String(a.task_date || '').localeCompare(String(b.task_date || '')) || (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0)
  || String(a.created_at || '').localeCompare(String(b.created_at || '')) || String(a.id).localeCompare(String(b.id));
// The board's columns for a day: { todo, drivers: [{ ...driver, rows }], done }. Planned tasks of an earlier day that are not finished stay in their driver's column,
// marked late, ahead of the day's own. Done shows what was finished on the day. Cancelled tasks are on no column.
export function boardColumns(rows, drivers, date) {
  const cols = new Map((drivers || []).map(d => [d.id, { ...d, rows: [] }]));
  const todo = [], done = [];
  for (const r of rows || []) {
    if (r.status === 'todo') todo.push(r);
    else if (r.status === 'done') { if (r.task_date === date) done.push(r); }
    else if (r.status === 'planned' && cols.has(r.assignee_id) && r.task_date <= date) cols.get(r.assignee_id).rows.push({ ...r, late: r.task_date < date });
  }
  for (const c of cols.values()) c.rows.sort(orderOf);
  todo.sort(orderOf);
  done.sort((a, b) => String(b.done_at || '').localeCompare(String(a.done_at || '')) || orderOf(a, b));
  return { todo, drivers: [...cols.values()], done };
}
// Where a card is dropped: { lane: 'todo' } | { lane: 'driver', id, date } | { lane: 'done' }. What dropping it there does, given what this person may do (taskActions):
// 'reorder' (it stays in its column and takes a new place), 'assign' (to a driver's day), 'unplan' (back to To plan), 'done', or '' when it stays where it is.
export function dropAction(row, target, acts) {
  if (!row || !target) return '';
  const s = row.status;
  if (target.lane === 'done') return s !== 'done' && acts.done ? 'done' : '';
  if (target.lane === 'todo') return s === 'todo' ? (acts.move ? 'reorder' : '') : (acts.move ? 'unplan' : '');
  if (target.lane === 'driver') {
    if (!acts.move || !target.id || !ymdOk(target.date)) return '';
    return s === 'planned' && row.assignee_id === target.id && row.task_date === target.date ? 'reorder' : 'assign';
  }
  return '';
}
// The ids of a column once `id` is placed at `index` in it (counted without `id`): the order a move sends.
export function placed(ids, id, index) {
  const rest = (ids || []).filter(x => x !== id);
  const at = Math.max(0, Math.min(rest.length, Number.isInteger(index) ? index : rest.length));
  return [...rest.slice(0, at), id, ...rest.slice(at)];
}
// The columns a task can be sent to from where it is (the "Move to" list on a phone): [[value, label, action, target]].
export function moveChoices(row, acts, drivers, date) {
  const out = [];
  const add = (value, label, target) => { const a = dropAction(row, target, acts); if (a && a !== 'reorder') out.push([value, label, a, target]); };
  add('todo', TASK_WORDS.toPlan, { lane: 'todo' });
  for (const d of drivers || []) add(`driver:${d.id}`, d.name, { lane: 'driver', id: d.id, date });
  add('done', TASK_WORDS.done, { lane: 'done' });
  return out;
}

// ---- the schedule board's driver rows: a driver's day is one cell ----
// The tasks in one driver's one day, in the order they are to be done (planned and done ones; cancelled are on no board).
export const cellRows = (rows, driverId, day) => (rows || []).filter(r => r.assignee_id === driverId && r.task_date === day && (r.status === 'planned' || r.status === 'done')).sort(orderOf);
// The ids of the tasks still to do in a cell, in order: what a move into that cell sends (a finished one keeps its place and is not named).
export const cellOpenIds = (rows, driverId, day) => cellRows(rows, driverId, day).filter(r => r.status === 'planned').map(r => r.id);
// How many tasks in a cell are done, of how many: "1 of 3".
export const cellProgress = cell => ({ done: cell.filter(r => r.status === 'done').length, total: cell.length });
// A task typed straight into a cell: what the quick add sends.
export const quickDraft = (title, driverId, day) => ({ title: clip(title, TITLE_MAX), assignee_id: driverId, task_date: day });
// The vehicle a driver holds, for their row's heading: "610" or "610, K104".
export const vehicleWords = driver => (driver?.vehicles || []).filter(Boolean).join(', ');
// Why a day is a warning for a driver ("On leave", "RDO", "Public holiday"), or ''. `off` is what the board says of that person that day: { leave, rdo, holiday }.
export const offWords = off => (off?.leave ? 'On leave' : off?.rdo ? 'RDO' : off?.holiday ? 'Public holiday' : '');

// ---- how a task reads ----
export const mapHref = (place, lat, lng) => {
  const la = Number(lat), lo = Number(lng);
  if (lat != null && lng != null && lat !== '' && lng !== '' && Number.isFinite(la) && Number.isFinite(lo)) return `https://www.google.com/maps/search/?api=1&query=${la},${lo}`;
  return two(place) ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(two(place))}` : '';
};
// The pick-up and drop-off of a task, as the lines a card shows: [{ key, label, place, href }].
export function placeLines(row) {
  const out = [];
  if (two(row?.from_place)) out.push({ key: 'from', label: TASK_WORDS.from, place: two(row.from_place), href: mapHref(row.from_place, row.from_lat, row.from_lng) });
  if (two(row?.to_place)) out.push({ key: 'to', label: TASK_WORDS.to, place: two(row.to_place), href: mapHref(row.to_place, row.to_lat, row.to_lng) });
  return out;
}
// "Kolbe Mickleham to Estia Bentleigh" for a card's second line.
export const routeWords = row => [two(row?.from_place), two(row?.to_place)].filter(Boolean).join(' to ');
export const jobWords = row => (row?.job_id ? `#${row.job_id}${two(row.job_display_name) || two(row.job_name) ? ` ${two(row.job_display_name) || two(row.job_name)}` : ''}` : '');
export const jobKeyOf = row => (row?.job_id ? `${row.company_id || ''}:${row.job_id}` : '');

// ---- the driver's day (Home in the Field view) ----
// What a driver sees from their published tasks (GET /tasks/mine) on a day: { open, sent, done, next, total, later }. `open` is what is still to do: today's and any earlier day's that
// were never finished (in order, the earlier ones first); `sent` is what they said they could not do; `done` is what was finished today; `next` is the first of `open`; `later` is the next
// published day with tasks, { date, count }, or null.
export function fieldDay(rows, today) {
  const mine = (rows || []).filter(r => r.status === 'planned' || r.status === 'done');
  const open = mine.filter(r => r.status === 'planned' && !r.cant_at && r.task_date <= today).sort(orderOf);
  const sent = mine.filter(r => r.status === 'planned' && !!r.cant_at && r.task_date <= today).sort(orderOf);   // the driver could not do these and the office has been told
  const done = mine.filter(r => r.status === 'done' && r.task_date === today).sort((a, b) => orderOf(a, b));
  const ahead = mine.filter(r => r.status === 'planned' && r.task_date > today).sort(orderOf);
  const later = ahead.length ? { date: ahead[0].task_date, count: ahead.filter(r => r.task_date === ahead[0].task_date).length } : null;
  return { open, sent, done, next: open[0] || null, total: open.length + sent.length + done.length, later };
}
export const progressWords = (doneCount, total) => (total > 0 && doneCount >= total ? 'All done' : `${doneCount} of ${total} done`);
export const laterWords = (later, today) => (later ? `${later.date === addDays(today, 1) ? 'Tomorrow' : dayWords(later.date)}: ${later.count === 1 ? '1 task' : `${later.count} tasks`}` : '');
// Whether a task on the driver's list is from an earlier day.
export const isLate = (row, today) => row?.status === 'planned' && row.task_date < today;

// ---- with no signal: what waits on the phone ----
// Done or Undo kept in the Field view's outbox (public/offline-queue.js) until there is signal. The entry's own id goes with it as client_ref, so a resend after a lost answer
// is the same action.
export const QUEUED_ACTIONS = ['done', 'reopen', 'cant', 'retry', 'note'];
export function queuedDraft(row, action, body = {}) {
  const t = taskTitle(row);
  const words = { done: `Mark “${t}” done`, reopen: `Undo done on “${t}”`, cant: `Tell the office about “${t}”`, retry: `Try “${t}” again`, note: `Note on “${t}”` }[action] || `Change “${t}”`;
  return { kind: 'task', method: 'POST', path: `/tasks/${encodeURIComponent(row.id)}/${action}`, body: { ...body },
    local_card: { task_id: row.id, action, words, reason: body.reason ?? null, note: body.note ?? null, done_note: body.done_note ?? null } };
}
// The tasks as the phone shows them while something waits: each with `waiting` (the action not yet sent, or null) and `failed` (the server's words when it refused one), and
// with what the action will do already showing. `entries` is this session's outbox.
export function applyQueued(rows, entries) {
  const mine = (entries || []).filter(e => e?.kind === 'task' && e.local_card?.task_id);
  return (rows || []).map(row => {
    let out = { ...row, waiting: null, failed: null };
    for (const e of mine.filter(x => x.local_card.task_id === row.id)) {
      if (e.status === 'failed') { out.failed = e.error || 'It couldn’t be sent'; continue; }
      out.waiting = e.local_card.action;
      if (e.local_card.action === 'done' && out.status === 'planned') out = { ...out, status: 'done' };
      if (e.local_card.action === 'reopen' && out.status === 'done') out = { ...out, status: 'planned' };
      if (e.local_card.action === 'cant' && out.status === 'planned') out = { ...out, cant_at: 'waiting', cant_reason: e.local_card.reason, cant_note: e.local_card.note };
      if (e.local_card.action === 'retry') out = { ...out, cant_at: null, cant_reason: null, cant_note: null };
      if (e.local_card.action === 'note' && out.status === 'done') out = { ...out, done_note: e.local_card.done_note };
    }
    return out;
  });
}

// ---- telling the driver ----
// One day's tasks in a few words for the note that goes with a publish: "Thu 26 Nov: Pick up pit; Take fuel cell to Jeff YG".
export function noteLine(date, rows) {
  const open = (rows || []).filter(r => r.status === 'planned').sort(orderOf);
  const list = open.map(r => taskTitle(r) + (two(r.to_place) ? ` to ${two(r.to_place)}` : ''));
  return `${dayWords(date)}: ${list.length ? list.join('; ') : 'nothing left to do'}`;
}
// What changed for a driver's day, as the key a publish compares with what it last told them: every task on it that is not cancelled, in order. Finishing a task does not change it.
export const tasksKey = rows => (rows || []).filter(r => r.status === 'planned' || r.status === 'done').sort(orderOf).map(r => `${r.id}:${r.title}`).join('|');
