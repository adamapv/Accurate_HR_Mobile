// What the app records as "now", and how a card's lunch falls: `node scripts/test-times.mjs` (Node 22.18+, which runs TypeScript as it is).
// Time worked goes in quarter hours, always taken UP (shared/field-core.js roundUp15), so a clock on at 07:03 is 07:15, never 07:00. The rules are the web app's own; this shows
// the app's clock uses them and the day's lunch is found from the day's other cards.
import { localNowQuarter } from '../src/lib/dates.ts';
import { dayLunchAt, planJobCard, roundUp15, hmMins } from '../shared/field-core.js';

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };
const RealDate = Date;
const at = (h, m) => { globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [2026, 11, 11, h, m, 30])); } }; };

console.log('\n-- the clock on and off');
for (const [h, m, want] of [[7, 3, '07:15'], [7, 0, '07:00'], [7, 15, '07:15'], [15, 31, '15:45'], [23, 50, '23:45'], [0, 1, '00:15']]) {
  at(h, m);
  check(localNowQuarter() === want, `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} on the phone's clock is recorded as ${want}`);
}
globalThis.Date = RealDate;
check(roundUp15('07:03') === '07:15' && roundUp15('') === '' && roundUp15('x') === 'x', 'a time that is not a time comes back as it was');

console.log('\n-- the day’s lunch on a short card');
const m = hmMins;
// 7:00 to 9:00 then 9:00 to 11:30 is one 4.5 hour day: the later card, too short for a lunch of its own, takes the half hour, 3.5 hours after the day began (10:30).
check(dayLunchAt(m('09:00'), m('11:30'), [{ start: m('07:00'), end: m('09:00') }]) === m('10:30'), 'two short cards that run on for 4.5 hours: the later one takes the half hour at 10:30');
check(dayLunchAt(m('09:00'), m('11:00'), [{ start: m('07:00'), end: m('09:00') }]) === null, 'but a day of exactly 4 hours is not over 4, so none comes off');
const day = [{ start: m('07:00'), end: m('10:00') }];
const lunchAt = dayLunchAt(m('10:00'), m('12:00'), day);
check(lunchAt === m('10:30'), 'two cards back to back over 4 hours: the half hour comes off the later one, 3.5 hours after the day starts');
check(dayLunchAt(m('10:00'), m('11:00'), [{ start: m('07:00'), end: m('09:00') }]) === null, 'a gap of half an hour or more is a break already taken, so nothing comes off');
check(dayLunchAt(m('07:00'), m('09:00'), []) === null, 'a card on its own takes no day lunch');
const plan = planJobCard('10:00', '12:00', true, [{ pct: 100 }], lunchAt);
check(plan.worked === 90 && plan.lunch === '10:30–11:00', 'the card with the day’s lunch: an hour and a half worked, lunch where the day puts it');
check(planJobCard('10:00', '12:00', true, [{ pct: 100 }]).worked === 120, 'and with nothing about the day it is the whole two hours, as before');

console.log(failures ? `\n${failures} failed` : '\nAll time checks passed');
process.exit(failures ? 1 : 0);
