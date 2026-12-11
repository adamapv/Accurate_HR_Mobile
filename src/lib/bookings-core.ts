// What Home's "Booked today" reads and sends, with nothing from React Native in it so scripts/test-bookings.mjs can run it in Node.
// A booking is one person booked for a start time and a length, often at a job. The person reads their own day from GET /bookings/mine, and Mark done is written through the
// outbox (shared/offline-queue.js) so it waits on the phone with no signal and is sent once. Which bookings make the day, what each one may do, and how it is worded are the web
// Field view's own rules (shared/booking-core.js); this file only wires them to the phone's reads and outbox. Postpone, Move and the visit notes are not here: their routes are not
// in AccurateHR's mobile contract (scripts/test-mobile-contract.mjs lists the day's read and Mark done), and the app only uses what the contract lists.
import { applyQueued, bookingActions, isAttending, onCalendar, queuedDraft, startDate } from '../../shared/booking-core.js';
import type { Draft, Entry } from './offline-core';

// A booking as GET /bookings/mine sends it (the fields the contract lists for it; the card reads these and no others).
export type Booking = {
  id: string; employee_id: string; title: string | null; starts_at: string; duration_mins: number; company_id: string | null; job_id: string | null; site_name: string | null;
  address: string | null; customer_name: string | null; contact_name: string | null; contact_phone: string | null; contact_email: string | null; notes: string | null;
  status: string; decision_note: string | null; created_by: string | null; employee_name: string | null; job_name: string | null; job_display_name: string | null;
  pm_name: string | null; previous_start: string | null; type_name: string | null; people: { id: string; name: string }[] | null; visit_notes: string | null;
};
export type MyBookings = { from: string; to: string; me: string; takes: boolean; rows: Booking[] };
// A booking with what is still waiting on the phone laid over it: `waiting` is the action not yet sent, `failed` the Worker's words when it refused one.
export type BookingRow = Booking & { waiting: 'postpone' | 'done' | 'visit' | null; failed: string | null };
type Access = Record<string, { scope: string; edit: boolean; approve: boolean }> | null | undefined;

// Everyone's Home reads their own day: someone can be booked as also attending without being a person who takes bookings (as the web Field view reads it).
export const bookingsPath = (today: string): string => `/bookings/mine?from=${today}&to=${today}`;

// The day as Home shows it: the person's own bookings and the ones they are also attending, that fall today and are on the calendar (or have something waiting on the phone or
// refused), with what is waiting laid over them. What is left to do comes first, then what is done, each in time order.
export function bookedToday(data: MyBookings | undefined, entries: Entry[], today: string): BookingRow[] {
  if (!data) return [];
  const me = data.me;
  return (applyQueued(data.rows || [], entries) as BookingRow[])
    .filter(r => (r.employee_id === me || (isAttending(r, me) as boolean)) && startDate(r) === today && ((onCalendar(r) as boolean) || !!r.waiting || !!r.failed))
    .sort((a, b) => Number(a.status !== 'booked') - Number(b.status !== 'booked') || a.starts_at.localeCompare(b.starts_at));
}

// What the person may do to one: Start (their own booking, still booked, with a job), Mark done (their own, still booked), and nothing for one they are only attending.
export type BookingMay = { mine: boolean; start: boolean; done: boolean };
export function bookingMay(row: BookingRow, me: string, access: Access): BookingMay {
  const acts = bookingActions(row, me, access) as { done: boolean };
  const mine = row.employee_id === me, open = row.status === 'booked';
  return { mine, start: mine && open && !!row.job_id, done: mine && open && !!acts.done };
}

// Mark done, as the outbox keeps it.
export const doneDraft = (row: { id: string; title: string | null; site_name: string | null; job_name: string | null; job_display_name: string | null; job_id: string | null }): Draft => queuedDraft(row, 'done') as unknown as Draft;

// The job a booking's Start clocks on to, in the shape the schedule's rows give it (shared/job-checks.js startStep reads these).
export const startRowOf = (row: Booking): { company_id: string | null; job_id: string; job_name: string | null } =>
  ({ company_id: row.company_id, job_id: row.job_id || '', job_name: row.job_name || row.job_display_name || null });

// ---- the safety read ----
// Home reads what goes with each job it offers Start on (GET /job-safety/for-jobs?jobs=company:job,company:job, at most 20). A booking's job is offered Start too, so its key is
// read with the schedule's, and only once it has been read is Start held for it: nothing is held on a guess.
export const SAFETY_KEYS_MAX = 20;
// (The route takes a company before the colon, so a booking with no company gets no key and nothing is read for it.)
export const bookingJobKeys = (rows: { company_id: string | null; job_id: string | null }[]): string[] =>
  [...new Set(rows.filter(r => r.job_id && r.company_id).map(r => `${r.company_id}:${r.job_id}`))];
// The schedule's keys (a comma list) and these, once each, at most as many as the route takes.
export const mergeKeys = (base: string, extra: string[]): string => [...new Set([...base.split(',').filter(Boolean), ...extra])].slice(0, SAFETY_KEYS_MAX).join(',');
// The keys a safety read was made for, from its path.
export const keysOfPath = (path: string | null | undefined): string[] => {
  const m = /[?&]jobs=([^&]*)/.exec(path || '');
  return m ? m[1].split(',').filter(Boolean) : [];
};
