// What the notification that stays up while someone is on the clock says, with nothing from React Native in it so scripts/test-clock-notice.mjs can run it
// in Node. `card` is the open job card with what is waiting on the phone laid over it (or null); `sameDay` is whether it is still today's shift
// (openCardState in shared/field-core.js). → null when there is nothing to show, else its key (which changes only when what it says does), title and body.
export const CLOCK_NOTICE_ID = 'on-the-clock';
export const CLOCK_CHANNEL = { id: 'clock', name: 'On the clock' };

// "07:05" as "7:05 am".
export function clock12(hm: string) {
  const [h, m] = String(hm || '').split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return String(hm || '');
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
type Card = { work_date: string; clock_on: string; job_id?: string | null; job_label?: string | null; activity_label?: string | null; pending?: boolean };
// When the card clocked on, as the phone's own clock counts it (milliseconds), so a timer on the lock screen can count up from it by itself; null for a date or time that is not one.
export function clockStartMs(work_date: string, clock_on: string): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(work_date || '')), t = /^(\d{1,2}):(\d{2})$/.exec(String(clock_on || ''));
  if (!d || !t) return null;
  const ms = new Date(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]).getTime();
  return Number.isFinite(ms) ? ms : null;
}
// `what` (the job or activity, '' when there is neither), `since` ("7:05 am") and `startMs` are the parts the iPhone's lock-screen card is made of; title and body are the notification's.
export type ClockNotice = { key: string; title: string; body: string; what: string; since: string; startMs: number | null; pending: boolean };
export function clockNotice(card: Card | null | undefined, sameDay: boolean): ClockNotice | null {
  if (!card || !card.clock_on || !sameDay) return null;
  const what = card.job_label || (card.job_id ? `#${card.job_id}` : card.activity_label || '');
  const since = clock12(card.clock_on);
  const title = `On the clock since ${since}`;
  const body = [what, card.pending ? 'Waiting to send' : '', 'Open AccurateHR to clock off'].filter(Boolean).join(' · ');
  return { key: `${card.work_date} ${card.clock_on} ${what} ${card.pending ? 1 : 0}`, title, body, what, since, startMs: clockStartMs(card.work_date, card.clock_on), pending: !!card.pending };
}
// What the lock-screen card is given (plain values only: it is drawn outside the app, from these and nothing else). null when there is no start to count from.
export type ClockCard = { what: string; since: string; startMs: number; note: string };
export function clockCard(n: ClockNotice | null): ClockCard | null {
  return n && n.startMs !== null ? { what: n.what || 'On the clock', since: `Since ${n.since}`, startMs: n.startMs, note: n.pending ? 'Waiting to send' : '' } : null;
}
// Apple takes a Live Activity off the lock screen 8 hours after it starts; a little before that the card is marked stale, so it stops counting as if it knew.
export const CLOCK_CARD_HOURS = 8;
export const CLOCK_ACTIVITY = 'OnTheClock';
