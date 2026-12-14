// Tests marking up a plan (src/lib/markup-core.ts) and what its screens are made of: `node scripts/test-markup.mjs` (Node 22.18+, which runs TypeScript as it is).
import { readFileSync, existsSync } from 'node:fs';
import { MARKUP_WORDS, imageType, markedUp, markedUpName, markupKind } from '../src/lib/markup-core.ts'
import { chatDocProblem, chatFileType } from '../shared/chat-core.js';

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');

console.log('\n-- which files can be marked up');
check(markupKind('Level 2 hydraulics.pdf') === 'pdf' && markupKind('PLAN.PDF') === 'pdf' && markupKind('site.jpg') === 'image' && markupKind('site.JPEG') === 'image' && markupKind('detail.png') === 'image', 'a PDF and a JPEG or PNG picture can be');
check(markupKind('spec.docx') === '' && markupKind('model.dwg') === '' && markupKind('photo.heic') === '' && markupKind('no extension') === '' && markupKind('') === '', 'anything else only opens');

console.log('\n-- the marked-up copy');
check(markedUpName('Level 2 hydraulics.pdf', 'file:///tmp/Level-2-hydraulics-marked-up.pdf') === 'Level 2 hydraulics (marked up).pdf', 'it is called by the original’s name, marked up');
check(markedUpName('site.jpg', 'file:///tmp/site-marked-up.png') === 'site (marked up).png' && markedUpName('site.jpg', 'file:///tmp/copy') === 'site (marked up).jpg', 'it takes the kind the copy really is, or else the original’s');
const pdf = markedUp('Level 2 hydraulics.pdf', 'file:///tmp/Level-2-hydraulics-marked-up.pdf'), pic = markedUp('site.jpg', 'file:///tmp/site-marked-up.jpg');
check(pdf.kind === 'pdf' && pdf.uri.endsWith('marked-up.pdf') && pic.kind === 'image' && markedUp('site.jpg', null) === null && markedUp('site.jpg', '') === null, 'a PDF goes as a document and a picture as a photo; with nothing drawn there is nothing to send');
check(!!chatFileType(pdf.name) && chatDocProblem({ name: pdf.name, size: 2_000_000 }, true) === '' && /over 10 MB/.test(chatDocProblem({ name: pdf.name, size: 11_000_000 }, true)), 'the copy’s name is one a chat takes as a document, and the chat’s own size rule decides');
check(imageType('a.png') === 'image/png' && imageType('a.jpg') === 'image/jpeg' && imageType('a.JPEG') === 'image/jpeg', 'a picture is uploaded as what it is');
check(Object.values(MARKUP_WORDS).every(w => typeof w === 'string' && w.length > 0), 'every word the screens say is there');

console.log('\n-- what the screens are made of');
const bridge = read('../src/lib/markup.ts'), docs = read('../src/app/shared-docs.tsx'), send = read('../src/app/send-to-chat.tsx'), core = read('../src/lib/markup-core.ts'), swift = read('../modules/plan-markup/ios/PlanMarkupModule.swift');
const mod = JSON.parse(read('../modules/plan-markup/expo-module.config.json'));
check(!/^import /m.test(core), 'the rules load nothing, so Node tests them');
check(/Platform\.OS !== 'ios' \|\| SAFE_MODE\) return null/.test(bridge) && /requireOptionalNativeModule<Native>\('PlanMarkup'\)/.test(bridge) && !/requireNativeModule\(/.test(bridge), 'the markup module is looked for only on an iPhone, never in safe mode, and a build without it is no error');
check(JSON.stringify(mod.platforms) === '["apple"]' && mod.apple.modules[0] === 'PlanMarkupModule' && /Name\("PlanMarkup"\)/.test(swift) && existsSync(new URL('../modules/plan-markup/ios/PlanMarkup.podspec', import.meta.url)), 'the module is built into the iPhone app only, under the name the app asks for');
check(/\.createCopy/.test(swift) && !/\.updateContents/.test(swift), 'the tools save a copy: the file given is never changed');
check(/offersMarkup = \(e: Entry\) => !!markupKind\(e\.name\) && can\(state\.me\.access, 'chat', 'edit'\) && canMarkUp\(\)/.test(docs) && /if \(!offersMarkup\(e\)\) return void open\(e\)/.test(docs), 'Mark up is offered only for a file that can be, to someone who can send in a chat, on a phone that has the tools; everyone else opens the file as before');
check(/dropFile\(file\);\s*\n\s*setBusy\(''\)/.test(docs), 'the file fetched to draw on is deleted whether or not anything was drawn');
check(/can\(state\.me\.access, 'chat', 'edit'\)\) return <Redirect/.test(send) && /chatDocProblem\(\{ name: what\.name, size \}, true\)/.test(send) && /chatDocUploadPath\(what\.name\)/.test(send) && /\/chat\/photo`/.test(send) && /`\/chat\/threads\/\$\{t\.id\}\/messages`/.test(send),
  'the copy is sent by the routes a chat’s own paperclip and camera use, under the chat’s own rules');
check(/sent\.current = true; dropFile\(what\.uri\)/.test(send) && /if \(!sent\.current\) dropFile\(what\?\.uri\)/.test(send), 'the copy is deleted once sent, and when the screen is left without sending');

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
