// The screens added to match the web Field view (company news, ...): `node scripts/test-parity.mjs`. Each may read and send only the routes AccurateHR's mobile contract lists for it, take every
// colour from the theme, and keep customer-specific words out of what it says. Everyone today has its own test (test-whole-day.mjs).
import { readFileSync } from 'node:fs';

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) failures++; };
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');

// file -> the routes it may use (a route is the path before any ? or template part)
const SCREENS = {
  '../src/allowance-approvals.tsx': ['/allowances/pending', '/allowances/decide'],
  '../src/rich.tsx': ['/announcements/picture'],
  '../src/news.tsx': ['/announcements', '/announcements/read'],
  '../src/work-history.tsx': ['/work-history/mine'],
  '../src/app/calendar.tsx': ['/calendar'],
  '../src/calendar-event.tsx': ['/org', '/calendar/events'],
  '../src/app/bookings.tsx': ['/bookings', '/bookings/', '/bookings/board', '/bookings/clashes', '/booking-types', '/jobs', '/job-cards/recent', '/schedule/mine', '/documents/upload-url'],
};
const routesIn = src => [...new Set([...src.matchAll(/['"`](\/[a-z][a-z0-9/-]*)/g)].map(m => m[1]).filter(p => !/^\/(job-card|day-review|week|day|schedule|approvals|onboarding|chats?|more|leave|uniforms|whole-day)$/.test(p)))];

for (const [file, allowed] of Object.entries(SCREENS)) {
  const src = read(file), name = file.split('/').pop();
  console.log(`\n-- ${name}`);
  const used = routesIn(src);
  check(used.length > 0 && used.every(r => allowed.includes(r)), `reads and sends only ${allowed.join(', ')}${used.every(r => allowed.includes(r)) ? '' : ` (found ${used.join(', ')})`}`);
  check(!/#[0-9A-Fa-f]{6}/.test(src.replace(/#FFFFFF/g, '')), 'every colour comes from the theme');
  check(!/(WorkSafe|WorkCover|Melbourne|Accurate Plumbing|simpro)/i.test(src), 'no customer’s name, city or regulator in what it says');
}

console.log(failures ? `\n${failures} failed` : '\nAll parity checks passed');
process.exit(failures ? 1 : 0);
