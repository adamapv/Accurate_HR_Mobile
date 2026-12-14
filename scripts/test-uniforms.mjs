// Tests what My uniforms reads and sends (src/lib/uniforms-core.ts): `node scripts/test-uniforms.mjs` (Node 22.18+, which runs TypeScript as it is). The rules (what a line is called, what
// can be taken, what a take must carry) are the web app's own (shared/uniform-core.js, tested in AccurateHR); this is the app's wiring of them: what can be taken and what cannot, what
// is sent and why not, a take sent again after a dropped answer being the same take, the Worker's words when it refuses, and that the screen keeps to what AccurateHR's mobile contract lists.
import { readFileSync } from 'node:fs';
import { askBody, askedWords, askOptions, confirmBody, confirmWhy, mayCancel, outsideRules, stageWords, chosenLines, issueFrom, issueWords, lineWords, makeRef, MAX_REQUEST_LINES, MAX_REQUEST_QTY, newLine, pictureUri, saysAsk, takeBody, takeOptions, UNIFORM_PATHS, waiting } from '../src/lib/uniforms-core.ts';

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };
const v = (id, colour, size, free) => ({ id, colour, size, available: free, free });
const shop = { person: { id: 'emp' }, used_by_item: {}, items: [
  { id: 'i1', name: 'Beanie', category: 'Caps', stocked: 1, self_serve: 1, picture: 'p1', variants: [v('v1', 'Black', 'One', 5), v('v2', 'Grey', 'One', 0)] },
  { id: 'i2', name: 'Polo shirt', category: 'Shirts', stocked: 1, self_serve: 0, picture: null, variants: [v('v3', 'Orange', 'L', 9)] },
  { id: 'i3', name: 'Hi-vis vest', category: 'Hi-vis', stocked: 1, self_serve: 1, picture: null, variants: [v('v4', null, null, 1), v('v5', null, 'XL', 3)] },
  { id: 'i4', name: 'Bought when asked', category: 'Other', stocked: 0, self_serve: 1, picture: null, variants: [v('v6', null, null, 4)] },
] };

console.log('-- what can be taken');
const opts = takeOptions(shop);
check(opts.map(o => o.variant_id).join() === 'v1,v4,v5', 'only an item marked for staff to take, kept in stock, with some free: not one with none left, one only the office gives out, or one bought when asked');
check(opts[0].label === 'Beanie · Black · One' && opts[0].free === 5 && opts[1].label === 'Hi-vis vest' && opts[2].label === 'Hi-vis vest · XL', 'each says what it is the way the web Field view does, and how many are free');
check(takeOptions(undefined).length === 0 && takeOptions({ items: [] }).length === 0, 'nothing read yet is nothing to take');
check(pictureUri('https://app.example/', 'i1', 'p 1') === 'https://app.example/api/hr/uniforms/picture?item=i1&v=p%201', 'the picture is asked for by item and version, with the person’s own session');

console.log('\n-- what is sent');
const l = (variant_id, qty = '1') => ({ ...newLine(), variant_id, qty });
let made = takeBody([l('v1', '2')], opts, 'ref-aaaaaaaa');
check(made.body?.client_ref === 'ref-aaaaaaaa' && JSON.stringify(made.body.lines) === '[{"variant_id":"v1","qty":2}]', 'a take is the lines chosen and a reference');
check(JSON.stringify(chosenLines([l('v1', '1'), l('v1', '2'), l('v4', '1'), l('', '3'), l('v5', '0')])) === '[{"variant_id":"v1","qty":3},{"variant_id":"v4","qty":1}]', 'the same colour and size twice is one line, and a line with nothing chosen or none of it is left out');
check(takeBody([newLine()], opts, 'ref-aaaaaaaa').error === 'Choose what you are taking.', 'nothing chosen is said, not sent');
check(/only 5 of Beanie · Black · One free/.test(takeBody([l('v1', '6')], opts, 'ref-aaaaaaaa').error) && /There is only 1 of Hi-vis vest free/.test(takeBody([l('v4', '2')], opts, 'ref-aaaaaaaa').error), 'more than are free on the shelf is said, with how many are');
check(/no longer on the shelf/.test(takeBody([l('v2', '1')], opts, 'ref-aaaaaaaa').error), 'one that has gone from the shelf is said before sending');
check(/^Take up to 20 of one item/.test(takeBody([l('v1', '25')], [{ ...opts[0], free: 99 }], 'ref-aaaaaaaa').error) && MAX_REQUEST_QTY === 20 && MAX_REQUEST_LINES === 20, 'more than the most of one item at a time is refused with the web app’s words');
check(/^[A-Za-z0-9_-]{8,64}$/.test(makeRef()) && makeRef() !== makeRef(), 'each send has a reference the Worker takes only once, and it is never the same twice');
check(UNIFORM_PATHS.take === '/uniforms/take' && UNIFORM_PATHS.person === '/uniforms/person' && UNIFORM_PATHS.shop === '/uniforms/shop', 'it uses the three routes the contract lists for this screen');

console.log('\n-- what the Worker says');
check(saysAsk('This is outside the item’s rules: Beanie is available after 3 months with the company. Ask for it instead, and your manager will decide.') && saysAsk('Hi-vis vest is not something you can take yourself: ask for it instead') && !saysAsk('Not enough free on the shelf to take: 2 × Beanie') && !saysAsk(undefined),
  'a refusal that says to ask instead is told from one that does not (the screen then says where asking is done)');

console.log('\n-- what the person has');
const issue = (id, extra = {}) => ({ id, created_at: '2026-12-01 03:00:00', method: 'issue', note: null, issued_by_name: 'Sam', acknowledged_at: null, acknowledged_name: null, lines: [{ variant_id: 'v3', qty: 2, colour: 'Orange', size: 'L', item_id: 'i2', item_name: 'Polo shirt' }], ...extra });
const issues = [issue('a'), issue('b', { acknowledged_at: '2026-12-02 01:00:00', acknowledged_name: 'Em' }), issue('c', { method: 'self', issued_by_name: null, acknowledged_at: '2026-12-03 01:00:00' })];
check(waiting(issues).map(i => i.id).join() === 'a' && waiting(undefined).length === 0, 'what was given and not confirmed is told from what was confirmed, and a take is confirmed already');
check(issueWords(issues[0]) === '2 × Polo shirt · Orange · L' && lineWords(issues[0].lines[0]) === '2 × Polo shirt · Orange · L', 'a line reads “2 × Polo shirt · Orange · L”');
check(issueFrom(issues[0]) === 'From Sam' && issueFrom(issues[2]) === 'You took these from the stockroom' && issueFrom(issue('d', { issued_by_name: null })) === '', 'and who it came from, or that the person took it themselves');

console.log('\n-- asking, requests and confirming receipt');
const ao = askOptions(shop);
check(ao.length === 6 && ao.find(o => o.variant_id === 'v3').label === 'Polo shirt · Orange · L' && ao.find(o => o.variant_id === 'v6').none && ao.find(o => o.variant_id === 'v6').label.endsWith('to be ordered'), 'an ask can be for anything offered to the person, not only what can be taken, with an item not kept in stock marked as ordered');
const ln = [{ ...newLine(), variant_id: 'v3', qty: '2' }];
const ab = askBody('replacement', ln, ' worn out ', '', 'ref-12345678');
check(ab.body && ab.body.reason === 'replacement' && ab.body.note === 'worn out' && ab.body.lines.length === 1 && ab.body.lines[0].qty === 2 && ab.body.client_ref === 'ref-12345678', 'an ask carries the reason, the note, the lines and its reference');
check(askBody('', ln, '', '', 'ref-12345678').error && askBody('replacement', [newLine()], '', '', 'ref-12345678').error, 'no reason, or nothing chosen, is said before sending');
check(askBody('replacement', [{ ...newLine(), variant_id: 'v3', qty: '21' }], '', '', 'ref-12345678').error, 'more than the most of one item at a time is said before sending');
check(outsideRules('This is outside the item’s rules: not long enough. Say why you need it.') && !outsideRules('Something else'), 'the Worker’s “outside the item’s rules” is what asks for the person’s own words');
const rq = { id: 'r1', status: 'pending', reason: 'replacement', note: 'worn', stage: 'office', lines: [], exception_reasons: [], exception_note: null, decided_by_name: null, decided_at: null, decision_note: null, created_at: '2026-12-01' };
check(askedWords(rq) === 'Replacement: worn' && stageWords(rq) === 'Waiting for the office', 'a request reads as its reason and where it has got to');
check(mayCancel(rq) && !mayCancel({ ...rq, status: 'declined' }), 'a pending request can be taken back; a declined one cannot');
check(confirmWhy('A') !== '' && confirmWhy('Sam Jones') === '' && confirmBody(' Sam Jones ', 'ref-12345678').signature_name === 'Sam Jones', 'confirming needs the full name, and sends it with the reference');

console.log('\n-- the screen');
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const screen = read('../src/app/uniforms.tsx'), core = read('../src/lib/uniforms-core.ts'), more = read('../src/app/(tabs)/more.tsx');
const code = text => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
check(/can\(state\.me\.access, 'uniforms'\)/.test(screen) && /can\(me\.access, 'uniforms'\) && <Row[^>]*My uniforms/.test(more), 'the screen and its row on More are for a level with the Uniforms area, and nobody else is offered a way in');
const sends = [...code(screen).matchAll(/api(?:<[^>]*>)?\(UNIFORM_PATHS\.(\w+)(?:\([^)]*\))?, \{ method: 'POST'/g)].map(m => m[1]).sort();
check((code(screen).match(/api(?:<[^>]*>)?\(/g) || []).length === 4 && sends.join() === 'cancel,confirm,requests,take', 'what it sends is a take, an ask, taking an ask back and confirming receipt: four sends, each a POST to a route in the contract');
check(/\/uniforms\/requests\/\$\{encodeURIComponent\(id\)\}\/cancel/.test(code(core)) && /\/uniforms\/issues\/\$\{encodeURIComponent\(id\)\}\/confirm/.test(code(core)) && /requests: '\/uniforms\/requests'/.test(code(core)), 'and the routes are the contract’s own');
check(/useRead<OnPerson>\(allowed \? UNIFORM_PATHS\.person : null\)/.test(screen) && /useRead<Shop>\(UNIFORM_PATHS\.shop\)/.test(screen), 'it reads the person and the shop, and nothing is read for a level without the area');
check(!/requestRules|takeVerdict|eligibility|issueWarnings/.test(code(screen) + code(core)), 'whether a take or an ask is inside an item’s rules is left to the Worker, whose words are shown as they come');
check(!/#[0-9A-Fa-f]{3,8}\b|rgba?\(/.test(code(screen)) && /useTheme\(\)/.test(screen), 'every colour comes from the theme, so Sunlight mode and Softer colours change it');
check(!/worksafe|workcover|melbourne|simpro/i.test(code(screen) + code(core)), 'no customer’s name, city or regulator in what the screen says');

console.log(failures ? `\n${failures} failed` : '\nAll uniform checks passed');
process.exit(failures ? 1 : 0);
