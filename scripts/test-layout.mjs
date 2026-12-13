// Tests the wide-screen column rule (src/lib/layout-core.ts): `node scripts/test-layout.mjs` (Node 22.18+, which runs TypeScript as it is).
import { splitPlan, gutterFor, isWide, MAX_WIDTH, SIDEBAR_OPEN, SIDEBAR_RAIL, SIDEBAR_WIDTH, WIDE_FROM, WIDE_MAX } from '../src/lib/layout-core.ts';

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };

console.log('\n-- the column');
check(MAX_WIDTH === 720, 'is 720 points wide at most');
check(gutterFor(360) === 0 && gutterFor(430) === 0 && gutterFor(720) === 0, 'a phone, and anything up to the column, has no side space: nothing changes there');
check(gutterFor(744) === 12 && gutterFor(810) === 45 && gutterFor(1024) === 152, 'an iPad upright has a little each side, and wider has more');
check(gutterFor(1080) === 180 && gutterFor(1366) === 323, 'on its side an iPad keeps the same column, in the middle');
check(gutterFor(811) === 45 && gutterFor(811) * 2 + MAX_WIDTH <= 811, 'the sides never take more than the screen has');

console.log('\n-- wide screens');
check(WIDE_FROM === 900 && WIDE_MAX > MAX_WIDTH && SIDEBAR_WIDTH > 0 && SIDEBAR_RAIL < SIDEBAR_OPEN && SIDEBAR_OPEN < 300, 'wide starts at 900 and spreads further than the column');
check(!isWide(360) && !isWide(430) && !isWide(744) && !isWide(834) && !isWide(899), 'a phone, and an iPad held upright, are not wide: nothing changes there');
check(isWide(900) && isWide(1024) && isWide(1180) && isWide(1366), 'an iPad on its side is wide');

console.log('\n-- two columns for a screen opened over the tabs');
check(splitPlan([false, false, false]) === null && splitPlan([]) === null, 'no headings: one column');
check(splitPlan([false, true, false, false]) === null, 'one section: one column');
const a = splitPlan([false, true, false, true, false]);
check(a && a.lead === 1 && a.cut === 3, 'two sections: the title stays across the top, one section in each column');
const b = splitPlan([true, false, true, false, true, false, true, false]);
check(b && b.lead === 0 && b.cut === 4, 'four alike sections: two and two');
const c = splitPlan([true, false, false, false, false, false, true, false]);
check(c && c.cut === 6, 'one long section and one short: the long one is alone in its column');

console.log(failures ? `\n${failures} failed` : '\nAll layout checks passed');
process.exit(failures ? 1 : 0);
