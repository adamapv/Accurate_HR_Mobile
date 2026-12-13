// Tests the wide-screen column rule (src/lib/layout-core.ts): `node scripts/test-layout.mjs` (Node 22.18+, which runs TypeScript as it is).
import { gutterFor, MAX_WIDTH } from '../src/lib/layout-core.ts';

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };

console.log('\n-- the column');
check(MAX_WIDTH === 720, 'is 720 points wide at most');
check(gutterFor(360) === 0 && gutterFor(430) === 0 && gutterFor(720) === 0, 'a phone, and anything up to the column, has no side space: nothing changes there');
check(gutterFor(744) === 12 && gutterFor(810) === 45 && gutterFor(1024) === 152, 'an iPad upright has a little each side, and wider has more');
check(gutterFor(1080) === 180 && gutterFor(1366) === 323, 'on its side an iPad keeps the same column, in the middle');
check(gutterFor(811) === 45 && gutterFor(811) * 2 + MAX_WIDTH <= 811, 'the sides never take more than the screen has');

console.log(failures ? `\n${failures} failed` : '\nAll layout checks passed');
process.exit(failures ? 1 : 0);
