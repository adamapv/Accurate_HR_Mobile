// The copied logic runs here as it does in the web app: `node scripts/test-shared.mjs`. The rules themselves are tested where they live (AccurateHR's npm run check);
// this only shows that every copied file loads with nothing from a browser, and that the ones the app already uses answer.
import { SHARED } from './shared-list.mjs';

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };
const mods = {};
for (const name of SHARED) {
  try { mods[name] = await import(new URL(`../shared/${name}`, import.meta.url).href); } catch (e) { mods[name] = null; console.log(`      ${name}: ${e.message}`); }
}
check(SHARED.every(n => mods[n]), `all ${SHARED.length} copied files load with no browser`);
const F = mods['field-core.js'], A = mods['access.js'];
const plan = F.planJobCard('07:00', '15:30', true, [{ pct: 100 }]);
check(plan.worked === 480 && plan.lunch === '10:30–11:00', 'a job card lays out as on the web (8 hours worked from 7 to 3:30, lunch at 10:30)');
check(F.openCardState({ card: { work_date: '2030-03-04', clock_on: '07:00' }, night: null, recent: [], date: '2030-03-04', time: '09:30' }).elapsed === 150, 'the clock says how long a card has been on');
check(A.can({ field_view: { scope: 'all', edit: false, approve: false } }, 'field_view') === true && A.can({ field_view: { scope: 'none', edit: false, approve: false } }, 'field_view') === false, 'an access level decides what a person sees');
// Approving leave that runs short (Approvals): the question offers only the leave types the company lets top up other leave (the Worker's short_top_up on each leave type).
{
  const short = F.leaveShortAsk([{ id: 'r', employee_name: 'Eve', type_name: 'Annual leave', leave_type_id: 'al', hours_requested: 16, balance_at_start: 8, balance_after: -8, accrual_hours: 0, start_date: '2030-03-04' }],
    [{ id: 'al', name: 'Annual leave', paid: 1 }, { id: 'rd', name: 'RDO', paid: 1, short_top_up: null }, { id: 'tb', name: 'Toolbox meeting', paid: 1, short_top_up: 0 }, { id: 'lw', name: 'Leave without pay', paid: 0 }], n => n + 'h');
  check(short.options.map(o => o[0]).join() === 'keep,leave:rd,unpaid', 'leave that runs short offers only a leave type that may top up other leave (not one with the tick taken off, nor an unpaid one)');
}
check(await F.sessionFingerprint('abc') !== await F.sessionFingerprint('abd') && (await F.sessionFingerprint('abc')).length === 16, 'a session has its own fingerprint');

console.log(failures ? `\n${failures} failed` : '\nAll shared logic checks passed');
process.exit(failures ? 1 : 0);
