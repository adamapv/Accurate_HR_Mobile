// Tests Everyone today (src/app/whole-day.tsx): `node scripts/test-whole-day.mjs`. The search and the day steps are the web app's own rules (shared/field-core.js); what is checked here is
// that they behave as the screen needs, and that the screen reads only the contract's one route and is offered only to a level with the area.
import { readFileSync } from 'node:fs';
import { wholeDayRows, wholeDayStep, WHOLE_DAY_WORDS } from '../shared/field-core.js';

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');

const rows = [
  { company_id: 1, job_id: 10, name: 'Bathroom', customer_name: 'Smith', site_name: 'High St', crew: [{ id: 'a', name: 'Sam Jones', aka: 'Sammy', me: true }, { id: 'b', name: 'Lee Wong', aka: null }], plant: ['Ute 1'] },
  { company_id: 1, job_id: 11, name: 'Roof', customer_name: 'Brown', site_name: 'Park Rd', crew: [{ id: 'c', name: 'Ana Silva', aka: null }], plant: [] },
];
console.log('\n-- the search');
check(wholeDayRows(rows).length === 2 && wholeDayRows(rows)[0].mine && !wholeDayRows(rows)[1].mine, 'nothing typed is every job, and says which one the person is on');
const lee = wholeDayRows(rows, 'lee');
check(lee.length === 1 && lee[0].job_id === 10 && lee[0].found.includes('b') && lee[0].crew.length === 2, 'a person’s name finds their job, which stays whole so you see who they are with');
check(wholeDayRows(rows, 'sammy').length === 1, 'a nickname finds them too');
check(wholeDayRows(rows, 'park rd').length === 1 && wholeDayRows(rows, '#11').length === 1, 'a site or a job number finds a job');
check(wholeDayRows(rows, 'zzz').length === 0, 'nothing matching shows nothing');

console.log('\n-- the day steps');
check(wholeDayStep('2026-12-14', '2026-12-14', -1) === '2026-12-13' && wholeDayStep('2026-12-14', '2026-12-14', 1) === '2026-12-15', 'steps a day either way');
check(wholeDayStep('2026-12-07', '2026-12-14', -1) === null && wholeDayStep('2026-12-28', '2026-12-14', 1) === null, 'stops a week back and two weeks ahead, where the Worker stops');
check(WHOLE_DAY_WORDS.back === 7 && WHOLE_DAY_WORDS.ahead === 14, 'the limits are the web app’s');

console.log('\n-- the screen');
const screen = read('../src/app/whole-day.tsx');
const reads = [...screen.matchAll(/\/schedule\/[a-z]+/g)].map(m => m[0]);
check(reads.length > 0 && reads.every(p => p === '/schedule/day'), 'it reads only /schedule/day, which the contract lists');
check(/can\(state\.me\.access, 'schedule_day'\)/.test(screen) , 'it is for a level with the Whole-day schedule area');
check(/allowed \? `\/schedule\/day/.test(screen), 'nothing is read for a level without it');
check(/useTheme\(\)/.test(screen) && !/#[0-9A-Fa-f]{6}/.test(screen.replace(/#FFFFFF/g, '')), 'every colour comes from the theme');
check(!/(WorkSafe|WorkCover|Melbourne|Accurate Plumbing|simpro)/i.test(screen), 'no customer’s name, city or regulator in what the screen says');

console.log(failures ? `\n${failures} failed` : '\nAll whole-day checks passed');
process.exit(failures ? 1 : 0);
