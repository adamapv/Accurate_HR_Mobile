// Tests the app's side of site tags (a sticker at a site that opens the app on its job): `node scripts/test-site-tag.mjs` (Node 22.18+, which runs TypeScript as it is).
// The rules are AccurateHR's own (shared/field-core.js, shared/job-checks.js); this checks that the app holds the tapped tag, draws its job through Home's own Start and claims the web address only when a build asks.
import { readFileSync } from 'node:fs';
import { clearSiteTag, onSiteTag, tapSiteTag, tappedSiteTag } from '../src/lib/site-tag.ts'
import { siteTagIdFrom, siteTagRow, withSiteTag } from '../shared/field-core.js';
import { startStep } from '../shared/job-checks.js';

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const ID = 'stg_abc123def456';

console.log('\n-- the tapped tag');
let told = 0; const off = onSiteTag(() => { told++; });
check(tappedSiteTag() === '' && !tapSiteTag('') && tappedSiteTag() === '' && told === 0, 'nothing is held to start with, and nothing is held for a link that is not a tag');
check(siteTagIdFrom(`https://app.example.test/tag/${ID}`) === ID && siteTagIdFrom(ID) === ID && siteTagIdFrom('../../etc') === '' && siteTagIdFrom('https://app.example.test/tag/nope') === '', 'the tag’s id is read out of its link by the shared rule; anything else is nothing');
check(tapSiteTag(siteTagIdFrom(ID)) && tappedSiteTag() === ID && told === 1, 'a tapped tag is held and Home is told');
clearSiteTag(); clearSiteTag();
check(tappedSiteTag() === '' && told === 2, 'closing it lets go of it, once');
off(); tapSiteTag(ID); check(told === 2, 'a screen that has gone is no longer told'); clearSiteTag();

console.log('\n-- its job, started as a scheduled job is');
const tag = { id: ID, company_id: '2', job_id: '4830', job_name: 'Brunswick Rd fit-out', site_address: '1 Brunswick Rd', label: 'Site shed door' };
const row = siteTagRow(tag, '2026-12-14', []);
check(row && row.scheduled === false && row.tag_id === ID && row.job_id === '4830' && row.work_date === '2026-12-14', 'a tag for a job that is not on today’s list is a row of its own, with the tag on it');
const onList = [{ work_date: '2026-12-14', company_id: '2', job_id: '4830', job_name: 'Brunswick Rd fit-out', activity: null }];
const same = siteTagRow(tag, '2026-12-14', onList);
check(same.scheduled === true && withSiteTag(onList, same)[0].tag_id === ID && withSiteTag(onList, row) === onList, 'a tag for a job already on today’s list marks that row, so the job is drawn once');
const step = startStep({ row, only: { section_id: 'S1', cost_centre_id: 'C1' }, hasJob: true, card: null, now: { date: '2026-12-14', time: '07:00' } });
check(step.clockOn && step.clockOn.tag_id === ID && step.clockOn.job_id === '4830', 'Start on it sends the tag with the clock-on');

console.log('\n-- what the screens are made of');
const home = read('../src/app/(tabs)/index.tsx'), screen = read('../src/app/tag/[id].tsx'), holder = read('../src/lib/site-tag.ts'), config = read('../app.config.js');
check(/canTag = can\(me\.access, 'site_tags'\)/.test(home) && /useRead<[^\n]*>\(canTag && tagId \? `\/site-tags\/\$\{encodeURIComponent\(tagId\)\}` : null\)/.test(home), 'Home asks the Worker about the tag only for a level with Site tags');
check(/!tagRow\.scheduled \? jobRow\(tagRow, false\)/.test(home) && !/tag_id/.test(home) && !/'\/job-cards'[^\n]*tag/.test(home), 'the tag’s job is drawn by Home’s own job row, so its Start is the scheduled job’s, held by the same safety checks; Home builds no clock-on of its own for it');
check(/tagRead\.error && !tagRow \? <Notice tone="warn">\{tagRead\.error\}<\/Notice>/.test(home), 'a tag that cannot be opened says why in the Worker’s own words');
check(/siteTagIdFrom\(id\)/.test(screen) && /<Redirect href="\/" \/>/.test(screen) && !/useRead|api\(/.test(screen), 'the tag’s screen reads nothing itself: it hands the id to Home');
check(!/^import /m.test(holder) && !/SecureStore|AsyncStorage|offline/.test(holder), 'the tapped tag is held in memory only');
check(/const tagLinks = process\.env\.SITE_TAG_LINKS === '1'/.test(config) && /\.\.\.\(tagLinks \? \{ associatedDomains/.test(config) && /\.\.\.\(tagLinks \? \{ intentFilters/.test(config) && /pathPrefix: '\/tag\/'/.test(config), 'the app claims the web address of a tag, and only /tag/, only in a build that asks for it');

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
