// Tests the fall gauge's rules (src/lib/fall-core.ts) and what its screen is made of: `node scripts/test-fall.mjs` (Node 22.18+, which runs TypeScript as it is).
import { readFileSync } from 'node:fs';
import { FALL_WORDS, LEVEL_UNDER, TARGETS, TOLERANCE, VERDICT_WORDS, fallFigure, fallOf, fallWords, judge, ownTarget, smooth, targetAngle, tiltOf, zeroFrom, zeroIsSane } from '../src/lib/fall-core.ts';

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };
const near = (a, b, by = 1e-6) => Math.abs(a - b) <= by;
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const rad = d => d * Math.PI / 180;
// What a phone's accelerometer reads with its long edge `deg` off level: flat on its back, and standing on its side edge.
const flat = deg => ({ x: 0, y: Math.sin(rad(deg)), z: -Math.cos(rad(deg)) });
const onEdge = deg => ({ x: -Math.cos(rad(deg)), y: Math.sin(rad(deg)), z: 0 });

console.log('\n-- how far off level the long edge is');
check(near(tiltOf(flat(0)), 0) && near(tiltOf(flat(1.432)), 1.432) && near(tiltOf(flat(-0.573)), -0.573), 'a phone flat on its back reads the angle of its long edge, with its sign');
check(near(tiltOf(onEdge(0.955)), 0.955) && near(tiltOf({ x: 0, y: 9.81 * Math.sin(rad(2)), z: 9.81 * Math.cos(rad(2)) }), 2), 'standing on its side edge reads the same, and so does a phone that counts in metres a second, whichever way up it calls positive');
check(tiltOf(null) === null && tiltOf({ x: 0, y: 0, z: 0 }) === null && tiltOf({ x: NaN, y: 0, z: 1 }) === null && near(tiltOf({ x: 0, y: 1, z: 0 }), 90), 'nothing is read from no reading, a phone in free fall or a number that is not one; a phone on its end is 90');

console.log('\n-- a reading that settles');
check(smooth(null, 1.2) === 1.2 && near(smooth(1, 2), 1.2) && near(smooth(1, 2, 1), 2), 'the first reading is taken as it is, and each later one moves the figure part of the way');
let s = null; for (let i = 0; i < 60; i++) s = smooth(s, i % 2 ? 0.62 : 0.52);
check(Math.abs(s - 0.57) < 0.03, 'a jittering reading settles near its middle');

console.log('\n-- zero, by turning the phone end for end');
// A spot that slopes 0.8 and a phone that reads 0.3 high: one way 1.1, the other way -0.5.
check(near(zeroFrom(1.1, -0.5), 0.3) && near(1.1 - zeroFrom(1.1, -0.5), 0.8), 'the phone’s own error is the middle of the two readings, wherever it was laid');
check(zeroIsSane(0.3) && zeroIsSane(-2.9) && !zeroIsSane(3.5) && !zeroIsSane(NaN), 'a zero too big to be a phone’s error is refused');

console.log('\n-- a fall as a plumber says it');
check(near(targetAngle(40), 1.4321, 1e-3) && near(targetAngle(60), 0.9548, 1e-3) && near(targetAngle(100), 0.5729, 1e-3), 'the three falls offered are the angles they should be');
const f = fallOf(targetAngle(60));
check(!f.level && near(f.oneIn, 60, 1e-6) && near(f.percent, 1.6667, 1e-3) && near(f.mmPerM, 16.667, 1e-2) && near(fallOf(-targetAngle(60)).oneIn, 60, 1e-6), 'an angle is a ratio, a percentage and millimetres in a metre, whichever way it tips');
check(fallOf(0).level && fallOf(LEVEL_UNDER - 0.01).level && fallOf(0).oneIn === null && !fallOf(LEVEL_UNDER + 0.01).level && fallOf(NaN).level, 'under what a phone can tell, it is level');
check(fallFigure(targetAngle(58)) === '1:58' && fallFigure(0) === '0' && fallFigure(targetAngle(7.5)) === '1:7.5' && fallFigure(-targetAngle(100)) === '1:100', 'the big figure is the ratio, with a decimal only when it is steep');
check(fallWords(targetAngle(40)) === '1 in 40 · 2.5% · 25 mm in a metre' && fallWords(0.01) === 'Level', 'and the line under it says the same in words');

console.log('\n-- against the fall wanted');
check(judge(targetAngle(60), 60) === 'ok' && judge(-targetAngle(60), 60) === 'ok' && judge(targetAngle(60) + TOLERANCE - 0.01, 60) === 'ok' && judge(targetAngle(60) - TOLERANCE + 0.01, 60) === 'ok', 'on the fall, either way up, and within a tenth of a degree of it');
check(judge(targetAngle(60) - TOLERANCE - 0.01, 60) === 'flat' && judge(0, 100) === 'flat' && judge(targetAngle(60) + TOLERANCE + 0.01, 60) === 'steep' && judge(targetAngle(40), 100) === 'steep', 'flatter than that is too flat and steeper is too steep');
check(VERDICT_WORDS.flat === 'Too flat' && VERDICT_WORDS.ok === 'On the fall' && VERDICT_WORDS.steep === 'Too steep', 'each is said in plain words');
check(TARGETS.map(t => t.key).join() === '40,60,100' && ownTarget('80') === 80 && ownTarget(' 1 in 80 ') === 80 && ownTarget('1:50') === 50 && ownTarget('') === null && ownTarget('abc') === null && ownTarget('2') === null && ownTarget('900') === null,
  'a fall of the person’s own is the number after "1 in", and one the gauge cannot aim at is refused');

console.log('\n-- the screen');
const screen = read('../src/app/fall-gauge.tsx'), more = read('../src/app/(tabs)/more.tsx'), config = read('../app.config.js'), core = read('../src/lib/fall-core.ts');
check(/const sensors = \(\) => require\('expo-sensors'\)/.test(screen) && !/^import .*expo-sensors/m.test(screen) && /SAFE_MODE/.test(screen), 'the sensor’s package is loaded only when the gauge is opened, and never in safe mode');
check(/can\(state\.me\.access, 'site_tools'\)/.test(screen) && /can\(me\.access, 'site_tools'\) && <Row[^\n]*\/fall-gauge/.test(more), 'the gauge and its row in More are shown only to a level with Site tools');
check(!/#[0-9A-Fa-f]{6}/.test(screen) && /useTheme\(\)/.test(screen) && /useDisplay\(\)/.test(screen) && !/Animated/.test(screen), 'every colour comes from the theme, nothing on it is animated, and Calmer screen slows the figure');
check(!/['"`]\/[a-z][a-z0-9/-]*['"`]/.test(screen.replace(/href="\/"/g, '')) && !/\bapi\(|useRead/.test(screen), 'it reads nothing from the server and sends nothing');
check(/\['expo-sensors', \{ motionPermission: false \}\]/.test(config), 'the build asks for no motion permission: the gauge reads only which way is down');
check(!/(WorkSafe|WorkCover|Melbourne|Accurate Plumbing|simpro)/i.test(screen + core) && !/^import /m.test(core), 'no customer’s name, city or regulator in what it says, and the rules need no phone');
check(FALL_WORDS.limit.includes('does not replace'), 'the screen says it is a quick check and not a level');

console.log(failures ? `\n${failures} failed` : '\nAll fall gauge checks passed');
process.exit(failures ? 1 : 0);
