// The company calendar's own rules, kept free of React and the browser so scripts/test-calendar-core.mjs can run them in Node and the phone app (its own repo) can use the
// same file: the layers and views, the days a view asks for, how the items sit on them (a bar across days or a chip on one), the order, what a layer filter and a
// search keep, the grid of a month, and the words a chip, a bar, a day and a scope are given. Nothing here reads the clock, storage or the page: today is passed in, and
// so is how a date is written (`fmt`), so the web app and the phone app say the same thing from the same data. Drawing (colours, the lanes' CSS, popovers) stays in
// public/calendar.js. The items are the answer of GET /calendar: { from, to, today, scope, items: [{ id, kind, layer, date, end_date, title, subtitle, tint, people }] }.
// Dates are 'YYYY-MM-DD' and times 'HH:MM' (24 hour).
import { addDaysYmd, weekdayOfYmd } from './pay-rules.js';
import { mondayOf } from './field-core.js';

const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

// ---- layers and views ----
// The layers, in the order they stack on a day. `tint` is the fallback colour name when an item has none of its own (a leave type and an event carry their own hex).
export const LAYERS = [
  { key: 'holidays', label: 'Public holidays', tint: 'amber', icon: 'sun' },
  { key: 'rdos', label: 'RDOs', tint: 'pink', icon: 'home' },   // the company's rostered days off, for the employee types that have them (ACC-321)
  { key: 'leave', label: 'Leave', tint: 'green', icon: 'calendar' },
  { key: 'jobs', label: 'Jobs on', tint: 'teal', icon: 'briefcase' },
  { key: 'people', label: 'People', tint: 'violet', icon: 'person' },
  { key: 'due', label: 'Due', tint: 'orange', icon: 'flag' },
  { key: 'events', label: 'Events', tint: 'blue', icon: 'megaphone' },
];
export const LAYER_BY_KEY = Object.fromEntries(LAYERS.map(l => [l.key, l]));
export const DOWS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const VIEWS = [['month', 'Month'], ['week', 'Week'], ['day', 'Day'], ['agenda', 'Agenda']];
export const AGENDA_DAYS = 30;
// A month cell lists at most this many chips; the rest are "+n more".
export const MONTH_CHIPS = 3;
export const isYmd = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
// The view a link or the first open asks for: a known one, else the day on a phone and the month on a computer.
export const calendarView = (raw, phone) => VIEWS.some(([v]) => v === raw) ? raw : (phone ? 'day' : 'month');
// The layers a link hides (?hide=leave,jobs): only the known ones.
export const hiddenLayers = raw => new Set(String(raw || '').split(',').filter(k => LAYER_BY_KEY[k]));
// The layers this person has at all: the ones their scope does not turn off.
export const layersShown = scope => LAYERS.filter(l => scope?.[l.key] && scope[l.key] !== 'none');
export const toggleLayer = (hidden, key) => { const n = new Set(hidden); n.has(key) ? n.delete(key) : n.add(key); return n; };
export const SECTION_TITLES = { leave: 'On leave', jobs: 'Jobs on', people: 'Milestones', due: 'Due today', events: 'Events', holidays: 'Public holiday', rdos: 'RDO' };
// The icon for a kind of item that has no person's face to show.
export const KIND_ICONS = { first_day: 'flag', last_day: 'door', anniversary: 'star', birthday: 'heart', one_on_one: 'person', review_start: 'star', review_end: 'star',
  licence_expiry: 'shield', licence_renewal: 'shield', plant_service: 'wrench', plant_rego: 'truck', plant_inspection: 'truck', work_order: 'wrench', whs_action: 'alert-triangle',
  announcement_start: 'megaphone', announcement_end: 'megaphone', holiday: 'sun', event: 'calendar' };
export const kindIcon = kind => KIND_ICONS[kind] || 'calendar';

// ---- items: bar or chip, colour, words ----
// A multi-day item (leave over a fortnight, a shutdown) is drawn as a bar across the days; a one-day item as a chip.
export const spans = it => !!it.end_date && it.end_date > it.date;
export const isDayMark = it => it.kind === 'holiday' || it.kind === 'rdo';   // a public holiday or an RDO shades the day and is not a chip
// What an item is coloured by: its own six-digit hex, else its tint, else its layer's. → { hex } | { tint } (the tint 'danger' is the overdue colour)
export function itemColour(it) {
  if (it.colour && /^#[0-9a-f]{6}$/i.test(it.colour)) return { hex: it.colour };
  return { tint: it.tint || LAYER_BY_KEY[it.layer]?.tint || 'slate' };
}
// '07:30' → '7:30 am'; '13:00' → '1 pm'.
export const fmtTime = hm => {
  if (!hm) return '';
  const [H, M] = String(hm).split(':').map(Number);
  const hh = H % 12 || 12, ap = H >= 12 ? 'pm' : 'am';
  return M ? `${hh}:${String(M).padStart(2, '0')} ${ap}` : `${hh} ${ap}`;
};
export const timeSpan = it => it.time ? fmtTime(it.time) + (it.end_time ? ` – ${fmtTime(it.end_time)}` : '') : '';
export const firstName = n => String(n || '').split(' ')[0];
// The short words on a month chip, and the longer ones on a bar.
export const chipLabel = it => it.kind === 'leave' ? (it.masked ? `${firstName(it.title)} away` : firstName(it.title)) : `${it.time ? fmtTime(it.time) + ' ' : ''}${it.title}`;
export const barLabel = it => it.kind === 'leave' ? `${it.title} · ${it.subtitle}` : it.title;
export const chipTitle = it => `${it.title}${it.subtitle ? ' · ' + it.subtitle : ''}`;
// The line under an item in the agenda: where, until when, the time, and whether it is waiting or a draft. `fmt.date` writes a date.
export const itemMeta = (it, fmt) => [it.subtitle, spans(it) && `until ${fmt.date(it.end_date)}`, timeSpan(it), it.status === 'pending' && 'waiting for approval', it.draft && 'draft'].filter(Boolean).join(' · ');
// "3 jobs, 2 away, 1 public holiday": what is on a day, in a few words.
export function summarise(list) {
  const n = k => list.filter(x => x.layer === k).length;
  const bits = [
    [n('jobs'), 'job', 'jobs'], [n('leave'), 'away', 'away'], [n('events'), 'event', 'events'], [n('people'), 'milestone', 'milestones'], [n('due'), 'due', 'due'], [n('holidays'), 'public holiday', 'public holidays'], [n('rdos'), 'RDO', 'RDOs'],
  ].filter(([c]) => c > 0).map(([c, one, many]) => `${c} ${c === 1 ? one : many}`);
  return bits.join(', ');
}
// What a day with only holidays or RDOs says about the rest of it.
export const NOTHING_ELSE = 'Nothing else is on the calendar.';
export const CLEAR_DAY = 'A clear day', NOTHING_ON_DAY = 'Nothing is on the calendar for this day.';
export const holidayHeadline = (hol, rdo) => hol ? `Public holiday: ${hol.title}` : rdo ? `${rdo.subtitle}: ${rdo.title}` : CLEAR_DAY;
export const dayClearNote = (hol, rdo) => hol || rdo ? NOTHING_ELSE : NOTHING_ON_DAY;
export const agendaEmpty = (from, to, fmt) => `Nothing on the calendar from ${fmt.short(from)} to ${fmt.short(to)}.`;
export const jobsOnWords = jobs => `${plural(jobs.length, 'job')} on${jobs.every(x => x.draft) ? ' (draft)' : ''}`;
// A jobs item's title is "#1234 Name": the number apart from the rest.
export function jobTitleParts(title) {
  const num = String(title).match(/^#\S+/)?.[0];
  return { num, rest: num ? String(title).slice(num.length).trim() : String(title) };
}
// The words under a leave row: its type, then when (a span, else its hours).
export const leaveRowMeta = (it, fmt) => [it.subtitle, spans(it) ? `${fmt.short(it.date)} – ${fmt.short(it.end_date)}` : it.hours ? `${it.hours}h` : null].filter(Boolean).join(' · ');
export const iconRowMeta = it => [timeSpan(it), it.subtitle].filter(Boolean).join(' · ');
// The details of one item: when it is, and the tags it carries. `fmt.date` and `fmt.range` write a date and a range.
export const itemWhen = (it, fmt) => [spans(it) ? fmt.range(it.date, it.end_date) : fmt.date(it.date), timeSpan(it), it.hours && `${it.hours}h`].filter(Boolean).join(' · ');
export const itemTags = it => [it.status === 'pending' && 'Waiting for approval', it.draft && 'Draft — staff can’t see it yet', it.masked && 'Away'].filter(Boolean);
export const peopleHeading = it => it.kind === 'job' ? 'On this job' : 'Who';
export const POPOVER_PEOPLE = 8;
export const peopleMore = it => it.people.length > POPOVER_PEOPLE ? `and ${it.people.length - POPOVER_PEOPLE} more` : '';
export const audienceLine = it => it.audience ? `For ${it.audience}` : '';

// ---- the days a view asks for ----
export const relDay = (iso, today) => iso === today ? 'Today' : iso === addDaysYmd(today, 1) ? 'Tomorrow' : iso === addDaysYmd(today, -1) ? 'Yesterday' : null;
// The last day of a month, from its first ('2026-02-01' → '2026-02-28').
export const monthEnd = monthStart => { const [y, m] = monthStart.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
// The first of the month `n` months from a date's.
export const monthStep = (date, n) => { const [y, m] = date.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10); };
// What GET /calendar is asked for in each view: { from, to } and, for a month, its first day, and for a week, its seven days.
export function calendarRange(view, date) {
  if (view === 'month') { const start = `${date.slice(0, 7)}-01`; return { from: start, to: monthEnd(start), monthStart: start }; }
  if (view === 'week') { const mon = mondayOf(date); return { from: mon, to: addDaysYmd(mon, 6), days: Array.from({ length: 7 }, (_, i) => addDaysYmd(mon, i)) }; }
  if (view === 'day') return { from: date, to: addDaysYmd(date, 1) };
  return { from: date, to: addDaysYmd(date, AGENDA_DAYS - 1) };
}
// The date Previous (-1) and Next (+1) go to: a month, a week, a day or the agenda's thirty days.
export const stepDate = (view, date, n) => view === 'month' ? monthStep(date, n) : addDaysYmd(date, n * (view === 'week' ? 7 : view === 'day' ? 1 : AGENDA_DAYS));
// A month as rows of seven (Monday first); a day outside the month is null.
export function monthWeeks(monthStart) {
  const first = monthStart.slice(0, 7) + '-01', last = Number(monthEnd(first).slice(8));
  const cells = Array((weekdayOfYmd(first) + 6) % 7).fill(null);
  for (let d = 1; d <= last; d++) cells.push(`${first.slice(0, 8)}${String(d).padStart(2, '0')}`);
  while (cells.length % 7) cells.push(null);
  const weeks = []; for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
// The title over the view. `fmt` writes: monthYear('2026-12-01'), long(date), short(date).
export function calendarTitle(view, date, range, today, fmt) {
  if (view === 'month') return fmt.monthYear(date);
  if (view === 'day') return relDay(date, today) ? `${relDay(date, today)} · ${fmt.short(date)}` : fmt.long(date);
  return `${fmt.short(range.from)} – ${fmt.short(range.to)}`;
}
// Today is disabled when the view already shows it.
export const onToday = (view, date, range, today) => range.from <= today && today <= range.to && (view !== 'day' || date === today);
// What a link into the calendar (#/calendar?date=…&view=…) changes while it is open: the date and the view, when they are valid and new.
export const linkChange = (hashDate, hashView, date, view) => ({
  date: isYmd(hashDate) && hashDate !== date ? hashDate : null,
  view: hashView && VIEWS.some(([v]) => v === hashView) && hashView !== view ? hashView : null,
});

// ---- items on days ----
// Every item on every day it covers, within the days asked for (or all of them). → Map(day → items)
export function expandByDay(items, from, to) {
  const map = new Map();
  for (const it of items) {
    const start = from && it.date < from ? from : it.date;
    const end = to && (it.end_date || it.date) > to ? to : (it.end_date || it.date);
    for (let day = start; day <= end; day = addDaysYmd(day, 1)) { if (!map.has(day)) map.set(day, []); map.get(day).push(it); }
  }
  return map;
}
// Lay the multi-day items out in lanes across one row of days (ISO strings; a month row has nulls where the
// month has not started or has ended), so a fortnight's leave is one bar and not ten chips. Each bar says which
// columns it covers and whether it began before the row (open) or runs past it (cont).
export function laneLayout(items, days) {
  const firstReal = days.findIndex(Boolean);
  let lastReal = days.length - 1;
  while (lastReal >= 0 && !days[lastReal]) lastReal--;
  if (firstReal < 0) return { bars: [], laneCount: 0 };
  const first = days[firstReal], last = days[lastReal];
  const segs = [];
  for (const it of items) {
    if (!spans(it) || it.date > last || it.end_date < first) continue;
    let s = days.indexOf(it.date); const open = s < 0; if (open) s = firstReal;
    let e = days.indexOf(it.end_date); const cont = e < 0; if (cont) e = lastReal;
    segs.push({ item: it, s, e, open, cont, lane: 0 });
  }
  segs.sort((a, b) => a.s - b.s || (b.e - b.s) - (a.e - a.s) || String(a.item.title).localeCompare(String(b.item.title)));
  const lanes = [];
  for (const seg of segs) {
    let lane = lanes.findIndex(l => l.every(x => x.e < seg.s || x.s > seg.e));
    if (lane < 0) { lane = lanes.length; lanes.push([]); }
    lanes[lane].push(seg); seg.lane = lane;
  }
  return { bars: segs, laneCount: lanes.length };
}
// The jobs on are counted, not listed in a month: a company has them on every working day, and listed they pushed everything else out.
export const monthShown = items => items.filter(x => x.layer !== 'jobs');
// A month cell: the day's holiday / RDO marks, its jobs counted, its chips (a phone gets every item as a dot, a computer the one-day ones that are not jobs) and how many do not fit.
export function monthCell(byDay, iso, compact) {
  const all = byDay.get(iso) || [];
  const jobs = all.filter(x => x.layer === 'jobs');
  const list = all.filter(x => compact ? true : (!spans(x) && x.layer !== 'jobs'));
  return { holiday: all.some(x => x.kind === 'holiday'), rdo: all.some(x => x.kind === 'rdo'), jobs, chips: list.slice(0, MONTH_CHIPS), more: Math.max(0, list.length - MONTH_CHIPS), list };
}
// A phone's month cell shows up to four dots, one for each different colour (`keyOf` gives an item's colour key).
export function monthDots(list, keyOf, max = 4) {
  const seen = new Set(), dots = [];
  for (const x of list) { const k = keyOf(x); if (!seen.has(k) && dots.length < max) { seen.add(k); dots.push(k); } }
  return dots;
}
// A week column's day header: its holiday, its RDO and who is away.
export function weekHead(byDay, iso) {
  const list = byDay.get(iso) || [];
  return { holiday: list.find(x => x.kind === 'holiday'), rdo: list.find(x => x.kind === 'rdo'), away: list.filter(x => x.kind === 'leave').flatMap(x => x.people || []) };
}
// The one-day items under a week column (holidays are in the header).
export const weekColumn = (byDay, iso) => (byDay.get(iso) || []).filter(x => !spans(x) && x.kind !== 'holiday');
// A day's panels: jobs first (they span the width), then the rest.
export const DAY_ORDER = ['jobs', 'leave', 'events', 'people', 'due'];
export const daySections = list => DAY_ORDER.map(k => ({ layer: LAYER_BY_KEY[k], rows: list.filter(x => x.layer === k) })).filter(s => s.rows.length);
// The day's count tiles: each layer this person has (not the holidays and RDOs), how many, and its tint.
export const dayTiles = (list, scope) => LAYERS.filter(l => l.key !== 'holidays' && l.key !== 'rdos' && scope?.[l.key] && scope[l.key] !== 'none')
  .map(l => ({ key: l.key, label: l.key === 'leave' ? 'Away' : SECTION_TITLES[l.key] || l.label, n: list.filter(x => x.layer === l.key).length, tint: l.tint }));
// The strip under a day: what is on tomorrow.
export function tomorrowLine(date, today, next) {
  const rel = relDay(addDaysYmd(date, 1), today);
  return { label: rel, words: next.length ? summarise(next) : 'nothing on the calendar yet' };
}
// The agenda: each item once, on its first day within the window. → [[day, items]] oldest day first
export function agendaGroups(items, from, to) {
  const groups = new Map();
  for (const it of items) {
    const day = it.date < from ? from : it.date;
    if (day > to) continue;
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(it);
  }
  return [...groups.keys()].sort().map(day => [day, groups.get(day)]);
}

// ---- what a search and the filters keep ----
// The people filter on the department and the company need who is in them: `deptIds` a Set of people ids (or null), `companyOf` a Map of person id → company id (or null).
// A holiday or an RDO is everyone's, so no filter hides one.
export const inCompany = (it, company, companyOf) => !company || isDayMark(it) || (it.company_id ? String(it.company_id) === company : (it.people || []).some(p => companyOf?.get(p.id) === company));
export function calendarFilter(items, { q = '', deptIds = null, company = '', companyOf = null } = {}) {
  const needle = String(q).trim().toLowerCase();
  return (items || []).filter(it =>
    (!needle || String(it.title).toLowerCase().includes(needle) || String(it.subtitle || '').toLowerCase().includes(needle) || (it.people || []).some(p => String(p.name || '').toLowerCase().includes(needle)))
    && (!deptIds || isDayMark(it) || (it.people || []).some(p => deptIds.has(p.id)))
    && inCompany(it, company, companyOf));
}
export const layerCounts = items => { const c = {}; for (const it of items) c[it.layer] = (c[it.layer] || 0) + 1; return c; };
export const visibleItems = (items, hidden) => items.filter(it => !hidden.has(it.layer));
export const departmentsOf = people => [...new Set(people.map(p => p.department).filter(Boolean))].sort();
// What this person's layers cover, in a line under the chips (so an empty month is not a mystery).
export function scopeNote(scope) {
  const words = { all: 'everyone’s', team: 'your team’s', own: 'your own' };
  const bits = [];
  if (words[scope.leave]) bits.push(`${words[scope.leave]} leave`);
  if (words[scope.jobs]) bits.push(`${words[scope.jobs]} jobs`);
  if (words[scope.people]) bits.push(`${words[scope.people]} milestones`);
  if (scope.due) bits.push('the due dates you can act on');
  if (!bits.length) return 'Public holidays and RDOs.';
  return `Showing ${bits.join(', ')} and the public holidays and RDOs.`;
}

// ---- Today (the dashboard's panel) ----
export const TODAY_ROWS = 4;
// One read of the week: today's items, tomorrow's, today's holiday and RDO, and what is later this week (leave, milestones, events, holidays, RDOs; not the jobs).
export function todayView(items, today) {
  const tomorrow = addDaysYmd(today, 1), weekEnd = addDaysYmd(today, 6);
  const byDay = expandByDay(items);
  const now = byDay.get(today) || [], next = byDay.get(tomorrow) || [];
  const later = items.filter(x => x.date > tomorrow && x.date <= weekEnd && (x.kind === 'leave' || x.layer === 'people' || x.layer === 'events' || isDayMark(x))).slice(0, TODAY_ROWS);
  const marks = now.filter(x => !isDayMark(x));
  return {
    now, next, later, hol: now.find(x => x.kind === 'holiday'), rdo: now.find(x => x.kind === 'rdo'),
    sections: LAYERS.filter(l => l.key !== 'holidays' && l.key !== 'rdos').map(l => [l, now.filter(x => x.layer === l.key)]).filter(([, rows]) => rows.length),
    summary: marks.length ? summarise(marks) : null, weekEnd,
  };
}
export const todayNothing = (hol, rdo) => hol || rdo ? 'Nothing else is on today.' : 'Nothing on the calendar today.';
export const TOMORROW_NOTHING = 'Nothing on the calendar yet.';
export const todayMore = n => `and ${n} more`;

// ---- Who is away ----
// Leave only, split into who is away today and who is off later, soonest first.
export function awaySplit(items, today) {
  const leave = items.filter(x => x.kind === 'leave');
  return { now: leave.filter(x => x.date <= today), soon: leave.filter(x => x.date > today).sort((a, b) => a.date.localeCompare(b.date)) };
}
export const AWAY_LATER = 'In the next two weeks';
// A month of leave as a planner: a row for each person who has leave in it (soonest first), the days that are holidays or RDOs, and each leave type with its colour (`colourOf` draws it).
export function leavePlan(items, from, to, colourOf) {
  const special = new Map(), people = new Map(), types = new Map();
  for (const x of items) {
    if (isDayMark(x)) { for (let d = x.date < from ? from : x.date; d <= (x.end_date || x.date) && d <= to; d = addDaysYmd(d, 1)) if (!special.has(d) || x.kind === 'holiday') special.set(d, x); continue; }
    if (x.kind !== 'leave') continue;
    const key = x.masked ? `away:${x.id}` : x.title;
    if (!people.has(key)) people.set(key, { key, name: x.title, leave: [] });
    people.get(key).leave.push(x);
    if (!x.masked && x.subtitle && !types.has(x.subtitle)) types.set(x.subtitle, colourOf(x));
  }
  const rows = [...people.values()].map(p => ({ ...p, first: p.leave.reduce((a, x) => (x.date < a ? x.date : a), '9999') }))
    .sort((a, b) => a.first.localeCompare(b.first) || a.name.localeCompare(b.name));
  return { special, rows, types: [...types] };
}
// The days of a month ('2026-12' → every date) and the Monday-first weekday of one (0 is Monday).
export const monthDays = month => Array.from({ length: Number(monthEnd(`${month}-01`).slice(8)) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
export const mondayDow = iso => (weekdayOfYmd(iso) + 6) % 7;
// A leave bar's first and last day-of-month within the month shown, and what it says on itself and on hover.
export function leaveBar(x, from, to) {
  return { s: Number((x.date < from ? from : x.date).slice(8)), e: Number(((x.end_date || x.date) > to ? to : (x.end_date || x.date)).slice(8)) };
}
export const leaveBarLabel = (x, bar) => bar.e - bar.s >= 2 ? (x.masked ? 'Away' : x.subtitle) : '';
export const leaveBarTitle = (x, fmt) => [x.title, x.subtitle, spans(x) ? `${fmt.short(x.date)} – ${fmt.short(x.end_date)}` : fmt.short(x.date), x.status === 'pending' && 'waiting for approval'].filter(Boolean).join(' · ');
export const NOBODY_THIS_MONTH = 'Nobody has leave this month.';
// Who is on leave today (this month's planner says it under the grid), and the line that names them.
export const awayToday = (items, today) => items.filter(x => x.kind === 'leave' && x.date <= today && (x.end_date || x.date) >= today);
export const NOBODY_AWAY = 'Nobody is on leave today.';
export const AWAY_NAMED = 6;
export const awayLine = away => away.length ? `Away today: ${away.slice(0, AWAY_NAMED).map(x => x.title).join(', ')}${away.length > AWAY_NAMED ? ` and ${away.length - AWAY_NAMED} more` : ''}` : NOBODY_AWAY;

// ---- adding or changing a company event (POST /calendar/events, PUT /calendar/events/:id; for a level that can) ----
export const EVENT_KINDS = [['meeting', 'Meeting'], ['training', 'Training'], ['toolbox', 'Toolbox talk'], ['social', 'Social'], ['shutdown', 'Shutdown'], ['other', 'Other']];
// What the form opens with: the event being changed, else a new one on `date` (or today) for the audience this person may reach. `scope` is the calendar's.
export function eventStart(event, date, scope, today) {
  const teamOnly = scope.events_reach === 'team';
  return {
    title: event?.title || '', kind: event?.kind || 'other', start_date: event?.start_date || date || today, end_date: event?.end_date || date || today,
    allDay: !event?.start_time, start_time: event?.start_time || '07:00', end_time: event?.end_time || '', colour: event?.colour || '', location: event?.location || '', notes: event?.notes || '',
    audience: event?.audience || (scope.events_everyone ? 'everyone' : 'people'), audience_departments: event?.audience_departments || (teamOnly && scope.my_department ? [scope.my_department] : []),
    people_ids: event?.people_ids || [], notify: 'none',
  };
}
// Picking a start date pulls the end date along when it would come before it.
export const eventPickStart = (form, start) => ({ ...form, start_date: start, end_date: !form.end_date || form.end_date < start ? start : form.end_date });
export const eventFlip = (list, v) => list.includes(v) ? list.filter(x => x !== v) : [...list, v];
// What stops the form being saved, in words; '' when nothing does.
export function eventProblem(form) {
  if (!form.title.trim()) return 'What is it? A title is needed.';
  if (form.audience === 'people' && !form.people_ids.length) return 'Pick at least one person.';
  if (form.audience === 'departments' && !form.audience_departments.length) return 'Pick at least one department.';
  return '';
}
// What is sent.
export const eventBody = form => ({
  title: form.title, kind: form.kind, start_date: form.start_date, end_date: form.end_date || form.start_date,
  start_time: form.allDay ? null : (form.start_time || null), end_time: form.allDay ? null : (form.end_time || null), colour: form.colour || null, location: form.location, notes: form.notes,
  audience: form.audience, audience_departments: form.audience === 'departments' ? form.audience_departments : [], people_ids: form.audience === 'people' ? form.people_ids : [], notify: form.notify,
});
export const eventSaid = (res, isNew) => res.notified ? `${isNew ? 'Added' : 'Saved'}, and ${plural(res.notified, 'person', 'people')} told` : isNew ? 'Added to the calendar' : 'Saved';
export const EVENT_REMOVE_CONFIRM = { title: 'Remove this event?', body: 'It comes off the calendar of everyone it is for. Nobody is told.', confirmLabel: 'Remove', danger: true };
export const EVENT_REMOVED = 'Removed';
// The people who can be picked (a team-only level picks from its team), those a search keeps, and the departments on offer.
export const eventPickable = (people, scope) => { const teamIds = scope.events_reach === 'team' ? new Set(scope.team_ids || []) : null; return people.filter(p => p.active !== 0 && (!teamIds || teamIds.has(p.id))); };
export const eventPeopleShown = (pickable, q) => { const needle = String(q || '').trim().toLowerCase(); return pickable.filter(p => !needle || String(p.name || '').toLowerCase().includes(needle) || String(p.department || '').toLowerCase().includes(needle)); };
export const eventDepartments = (people, scope) => scope.events_reach === 'team' ? (scope.my_department ? [scope.my_department] : []) : [...new Set(people.map(p => String(p.department || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
export const eventAudienceOptions = (scope, departments) => [scope.events_everyone && ['everyone', 'Everyone'], departments.length > 0 && ['departments', scope.events_reach === 'team' ? 'My department' : 'Departments'], ['people', 'Picked people']].filter(Boolean);
export const eventPickedText = n => n ? `${plural(n, 'person', 'people')} picked` : 'Nobody picked yet.';
