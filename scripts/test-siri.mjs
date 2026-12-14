// Tests the app's side of the Siri shortcuts (iPhone and iPad): `node scripts/test-siri.mjs` (Node 22.18+, which runs TypeScript as it is).
// A shortcut only opens the app at a screen. This checks where each link leads for which access level, that the Swift acts on nothing itself,
// and that the shortcuts are in a build only when it asks.
import { readFileSync } from 'node:fs';
import { SIRI_LINKS, siriScreen } from '../src/lib/siri-core.ts';

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
// A stand-in for the shared `can`: the level is a list of "area" or "area:need".
const can = (access, area, need) => access.includes(need ? `${area}:${need}` : area);

console.log('\n-- where a shortcut leads');
check(siriScreen('clock', [], can) === '/' && siriScreen('clock', ['purchase_orders:edit', 'whs'], can) === '/', 'clock on and clock off open Home, whatever the level: Start and Finish are Home’s own');
check(siriScreen('po', ['purchase_orders:edit'], can) === '/pos' && siriScreen('po', ['purchase_orders'], can) === '/' && siriScreen('po', [], can) === '/', 'raise a PO opens purchase orders only for a level that can raise one');
check(siriScreen('hazard', ['whs'], can) === '/report-hazard' && siriScreen('hazard', [], can) === '/', 'report a hazard opens the form only for a level with safety reports');
check(siriScreen('nope', ['whs', 'purchase_orders:edit'], can) === '/' && siriScreen(undefined, ['whs'], can) === '/' && siriScreen('../sign-in', ['whs'], can) === '/', 'a link that is not a shortcut opens Home');

console.log('\n-- what it is made of');
const swift = read('../plugins/siri/AppShortcuts.swift'), plugin = read('../plugins/siri-shortcuts.js'), screen = read('../src/app/siri/[what].tsx'), core = read('../src/lib/siri-core.ts'), config = read('../app.config.js');
const opened = [...swift.matchAll(/openScreen\("([a-z]+)"\)/g)].map(m => m[1]);
check(opened.length === 4 && opened.every(w => SIRI_LINKS.includes(w)), 'every shortcut opens a link the app knows');
check((swift.match(/static let openAppWhenRun: Bool = true/g) || []).length === 4 && !/URLSession|URLRequest|Keychain|UserDefaults|FileManager/.test(swift), 'a shortcut opens the app and nothing more: it asks the server nothing and keeps nothing');
const phrases = [...swift.matchAll(/phrases: \[([^\]]*)\]/g)].flatMap(m => m[1].split('", "'));
check(phrases.length >= 8 && phrases.every(p => p.includes('\\(.applicationName)')) && !/Accurate|Plumbing|WorkSafe|Melbourne/.test(swift.replace(/^\/\/.*$/gm, '')), 'every phrase names the app by the name the phone has for it, and no customer’s word is written in');
check(/__SCHEME__/.test(swift) && /\.replace\('__SCHEME__', scheme\)/.test(plugin) && /addBuildSourceFileToGroup/.test(plugin), 'the plugin puts the file in the app’s own target with this build’s link scheme');
check(!/^import /m.test(core), 'the rule loads nothing, so Node tests it');
check(/state\.status !== 'signedIn'\) return <Redirect href="\/" \/>/.test(screen) && /siriScreen\(what, state\.me\.access, can\)/.test(screen) && !/useRead|api\(|offline/.test(screen), 'the link’s screen reads nothing: signed out it goes to Home (and so to sign-in), signed in the access level decides');
check(/const siri = process\.env\.IOS_SIRI === '1' \|\| info\.siri === true/.test(config) && /\.\.\.\(siri \? \[\['\.\/plugins\/siri-shortcuts'/.test(config), 'a build has the shortcuts only when it asks for them');

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
