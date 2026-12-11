// The person's bookings for Home: today's list read (kept for reading with no signal, for this session), what is waiting in the outbox laid over it, and Mark done.
// A tap is written through the outbox, never straight to the Worker, so Mark done with no signal waits on the phone and is sent once.
import { useCallback, useMemo, useState } from 'react';
import { feel } from './haptics';
import { bookedToday, bookingsPath, doneDraft, type BookingRow, type MyBookings } from './bookings-core';
import { useSession } from './session';
import { useOutbox } from './use-outbox';
import { useRead } from './use-read';

export function useBookings(today: string) {
  const { offline } = useSession();
  const read = useRead<MyBookings>(bookingsPath(today));
  const queued = useOutbox();
  const [busy, setBusy] = useState('');       // the booking being sent right now
  const [problem, setProblem] = useState(''); // the Worker's words when it refused a tap
  const rows = useMemo(() => bookedToday(read.data, queued, today), [read.data, queued, today]);
  const { reload } = read;
  // true when the tap was taken: sent, or kept on the phone to be sent when there is signal. A refusal is put in `problem`.
  const done = useCallback(async (row: BookingRow): Promise<boolean> => {
    setProblem(''); setBusy(row.id);
    let taken = false;
    try {
      const r = await offline.submit(doneDraft(row));
      if (r.outcome === 'sent') await reload();
      feel.saved();
      taken = true;
    } catch (e) {
      setProblem(e instanceof Error && e.message ? e.message : 'That did not work. Try again.');
      await reload();   // the booking may have been changed in the office: show it as it is
    }
    setBusy('');
    return taken;
  }, [offline, reload]);
  return { read, rows, me: read.data?.me || '', busy, problem, done };
}
