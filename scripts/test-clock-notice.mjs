// Tests what the on-the-clock notification says (src/lib/clock-notice-core.ts): `node scripts/test-clock-notice.mjs` (Node 22.18+, which runs TypeScript as it is).
import { readFileSync } from 'node:fs';
import { CLOCK_CARD_HOURS, clock12, clockCard, clockNotice, clockStartMs } from '../src/lib/clock-notice-core.ts';
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };

console.log('\n-- the notification while someone is on the clock');
check(clock12('07:05') === '7:05 am' && clock12('00:30') === '12:30 am' && clock12('12:00') === '12:00 pm' && clock12('22:15') === '10:15 pm' && clock12('') === '', 'a time reads as the clock on the wall');
const card = { work_date: '2026-11-13', clock_on: '07:12', job_id: '4471', job_label: '#4471 Hot water', activity_label: null };
const n = clockNotice(card, true);
check(n.title === 'On the clock since 7:12 am' && n.body === '#4471 Hot water · Open AccurateHR to clock off', 'it says when the person clocked on, on what, and where to clock off');
check(clockNotice(null, true) === null && clockNotice(card, false) === null && clockNotice({ ...card, clock_on: '' }, true) === null, 'nothing shows with nobody on the clock, or for a card left open from another day');
check(clockNotice({ ...card, job_label: null }, true).body.startsWith('#4471 ·') && clockNotice({ ...card, job_label: null, job_id: null, activity_label: 'Workshop' }, true).body.startsWith('Workshop ·')
  && clockNotice({ ...card, job_label: null, job_id: null }, true).body === 'Open AccurateHR to clock off', 'a job with no name shows its number, an activity its name, and neither just the way to clock off');
check(clockNotice({ ...card, pending: true }, true).body.includes('Waiting to send') && clockNotice({ ...card, pending: true }, true).key !== n.key && clockNotice({ ...card }, true).key === n.key
  && clockNotice({ ...card, clock_on: '07:13' }, true).key !== n.key, 'a clock-on still waiting on the phone says so, and the notification is only redrawn when what it says changes');

console.log('\n-- the iPhone lock-screen card');
check(clockStartMs('2026-11-13', '07:12') === new Date(2026, 10, 13, 7, 12).getTime() && clockStartMs('2026-11-13', '') === null && clockStartMs('', '07:12') === null && clockStartMs('13/11/2026', '07:12') === null, 'the start a timer counts from is the card’s own date and time on the phone’s clock, and nothing for a date or time that is not one');
const c = clockCard(n);
check(c && c.what === '#4471 Hot water' && c.since === 'Since 7:12 am' && c.startMs === n.startMs && c.note === '' && Object.values(c).every(v => typeof v === 'string' || typeof v === 'number'), 'the card is given the job, since when and the start to count from, as plain values');
check(clockCard(clockNotice({ ...card, pending: true }, true)).note === 'Waiting to send' && clockCard(clockNotice({ ...card, job_label: null, job_id: null }, true)).what === 'On the clock' && clockCard(null) === null && clockCard({ ...n, startMs: null }) === null, 'a clock-on waiting on the phone says so, a card with no job still says something, and there is no card with nobody on the clock');
check(CLOCK_CARD_HOURS === 8, 'the card is marked out of date just before the 8 hours Apple keeps one up');
const act = read('../src/lib/clock-activity.ts'), layout = read('../src/clock-activity-layout.tsx'), notice = read('../src/clock-notice.tsx'), clear = read('../src/lib/clock-notice-clear.ts'), config = read('../app.config.js'), pkg = JSON.parse(read('../package.json'));
check(/LOCK_CLOCK = Platform\.OS === 'ios' && HAS_LOCK_CLOCK && !SAFE_MODE/.test(act) && !/^import [^\n]*from 'expo-widgets'/m.test(act.replace(/^import type[^\n]*\n/gm, '')) && /require\('expo-widgets'\)/.test(act) && (act.match(/if \(!LOCK_CLOCK\) return/g) || []).length === 2,
  'the card is only for an iPhone build that carries it, never in safe mode, and its package is loaded only when first needed');
check(/'widget';/.test(layout) && !/^import (?!type)/m.test(layout) && !/useTheme|useSession|@shared/.test(layout), 'the card’s layout loads nothing into the app and uses nothing of the app’s: only what it is given');
check(/if \(card && await showClockActivity\(card\)\)/.test(notice) && notice.indexOf('showClockActivity(card)') < notice.indexOf('await allowed()'), 'the card is shown in place of the notification, and the notification is still there when the phone will not show a card');
check(/await endClockActivity\(\)/.test(clear), 'clocking off, signing out and a new sign-in take the card down with the notification');
check(/const pushIos = process\.env\.IOS_PUSH === '1' \|\| info\.pushIos === true/.test(config) && /os === 'android' \? HAS_PUSH : HAS_PUSH_IOS/.test(read('../src/lib/push.ts')), 'an iPhone registers for the Worker’s notifications only in a build that asks for it');
check(/const lockClock = process\.env\.IOS_LOCK_CLOCK === '1' \|\| info\.lockClock === true/.test(config) && /\.\.\.\(lockClock \? \[\['expo-widgets'/.test(config) && !/^\s*'expo-widgets'/m.test(config), 'a build has the card’s target only when it asks for it');
check(JSON.stringify(pkg.expo?.autolinking?.android?.exclude) === JSON.stringify(['expo-widgets', '@expo/ui']), 'neither package is built into the Android app');

console.log(failures ? `\n${failures} failed` : '\nAll clock notice checks passed');
process.exit(failures ? 1 : 0);
