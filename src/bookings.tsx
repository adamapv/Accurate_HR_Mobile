// Booked today on Home: the bookings the office has made for the person (a survey, an inspection, a measure-up), each at its time with where, who to ask for, the job and the notes,
// Call and Map, Start when it is at a job, and Mark done. What makes the day, what each booking may do and the words are the web Field view's own (shared/booking-core.js); what is read
// and sent is src/lib/use-bookings.ts, and with no signal Mark done waits in the outbox like every other write. Start is the same Start as a scheduled job's, with the same safety
// checks in front of it (Home passes it in as `startFor`), so a booking is never a way round them. Nothing shows when there are no bookings today.
import { Alert, Linking, View } from 'react-native';
import { router } from 'expo-router';
import { BOOKING_WORDS, bookingMeta, bookingTitle, hasVisit, jobWords, openVisitLabel, mapHref, rescheduledWords, statusWord, telHref, timeSpan } from '@shared/booking-core.js';
import { Chip, Line } from '@/job-row';
import { bookingMay, type BookingRow } from '@/lib/bookings-core';
import { useBookings } from '@/lib/use-bookings';
import { Body, Button, Card, Heading, Notice, Pill, Problem } from '@/ui';

export type StartParts = { safety: React.ReactNode; controls: React.ReactNode };
type Access = Record<string, { scope: string; edit: boolean; approve: boolean }> | null | undefined;
const W = BOOKING_WORDS as { today: string; done: string; noJob: string };

function Booking({ row, me, access, busy, startParts, onDone }: { row: BookingRow; me: string; access: Access; busy: boolean; startParts: StartParts | null; onDone: () => void }) {
  const may = bookingMay(row, me, access);
  const tel = telHref(row.contact_phone) as string, map = mapHref(row.address) as string;
  const open = (href: string) => { void Linking.openURL(href).catch(() => { /* no phone or maps app: the number and address are written out */ }); };
  const contact = [row.contact_name, row.contact_phone, row.contact_email].filter(Boolean).join(' · ');
  const meta = bookingMeta(row) as string, resched = rescheduledWords(row) as string;
  const also = (row.people || []).map(p => p.name).join(', ');
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flex: 1 }}><Body strong>{timeSpan(row) as string}</Body></View>
        {row.waiting ? <Pill tone="info">Waiting to send</Pill> : row.status !== 'booked' ? <Pill tone={row.status === 'done' ? 'ok' : 'warn'}>{statusWord(row.status) as string}</Pill> : null}
      </View>
      {!!row.failed && <Notice tone="danger">{`Not sent: ${row.failed} See the list near the top of Home to try again or discard it.`}</Notice>}
      <Body strong>{bookingTitle(row) as string}</Body>
      {!!meta && <Body tone="muted">{meta}</Body>}
      {!may.mine && <Line icon="person-outline">{`You are attending with ${row.employee_name || 'them'}. It is theirs to finish.`}</Line>}
      {!!also && <Line icon="people-outline">{`Also ${also}`}</Line>}
      {!!row.job_id && <Line icon="briefcase-outline">{jobWords(row) as string}</Line>}
      {!!row.pm_name && <Line icon="person-circle-outline">{`${row.pm_name} (project manager)`}</Line>}
      {!!contact && <Line icon="call-outline">{contact}</Line>}
      {!!row.notes && <Notice tone="info" icon="chatbox-ellipses-outline">{row.notes}</Notice>}
      {!!resched && <Body tone="muted">{resched}</Body>}
      {hasVisit(row) && <Line icon="document-text-outline">Visit notes written</Line>}
      {(!!tel || !!map) && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {!!tel && <Chip icon="call-outline" label="Call" full={`Call ${row.contact_name || 'the contact'}`} onPress={() => open(tel)} />}
          {!!map && <Chip icon="navigate-outline" label="Map" full="Open the address in maps" onPress={() => open(map)} />}
        </View>
      )}
      {may.start && startParts?.safety}
      {may.start && startParts?.controls}
      {may.done && (
        <Button kind={row.job_id ? 'plain' : 'primary'} icon="checkmark-circle-outline" busy={busy}
          onPress={() => Alert.alert(bookingTitle(row) as string, 'Mark this booking done?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Mark done', onPress: onDone }])}>{W.done}</Button>
      )}
      <Button kind="plain" icon="open-outline" onPress={() => router.push({ pathname: '/bookings', params: { id: row.id } })}>{openVisitLabel(row) as string}</Button>
      {may.mine && row.status === 'booked' && <Body tone="muted">{row.job_id ? 'Your time on this job today marks it done.' : `${W.noJob}: mark it done when you have finished.`}</Body>}
    </Card>
  );
}

export function BookedToday({ bookings, access, startFor }: { bookings: ReturnType<typeof useBookings>; access: Access; startFor: (row: BookingRow) => StartParts | null }) {
  const { rows, me, busy, problem, done } = bookings;
  if (rows.length === 0) return null;
  return (
    <View style={{ gap: 12 }}>
      <Heading>{W.today}</Heading>
      <Problem>{problem}</Problem>
      {rows.map(r => <Booking key={r.id} row={r} me={me} access={access} busy={busy === r.id} startParts={startFor(r)} onDone={() => { void done(r); }} />)}
    </View>
  );
}
