// My daily notes: a short note of the person's day each morning and of tomorrow each evening, each at an hour they choose and each optionally emailed too. The hours, the
// wording, what the form opens with and what it saves are the web app's own rules (shared/field-core.js). The screen keeps the address it had as "My morning note", so a link to
// it from an older notification or help page still leads here.
import { useState } from 'react';
import { Redirect, router } from 'expo-router';
import { DAY_NOTE_ABOUT, DAY_NOTE_HOURS, DAY_NOTE_SWITCH, DAY_NOTE_WHERE, EVE_NOTE_ABOUT, EVE_NOTE_HOURS, EVE_NOTE_SWITCH, NOTE_EMAIL_OFF, NOTES_TITLE, dayNoteEmailLabel, emailIsOn, hourLabel, notesDraft, notesSaid, notesStart } from '@shared/field-core.js';
import { useSession } from '@/lib/session';
import { Body, Button, Card, Heading, Problem, Screen, Title } from '@/ui';
import { PickField, Tick } from '@/whs';

type Note = { on: boolean; hour: number; email: boolean };
type Both = { morning: Note; evening: Note };

// One note: its switch, the hour it arrives, and whether it is emailed as well.
function NoteSection({ title, about, switchLabel, hours, value, onChange, canEmail, address, emailOn }: { title: string; about: string; switchLabel: string; hours: number[]; value: Note; onChange: (n: Note) => void;
  canEmail: boolean; address: string; emailOn: boolean }) {
  return (
    <>
      <Heading>{title}</Heading>
      <Card>
        <Body tone="muted">{about}</Body>
        <Tick label={switchLabel} value={value.on} onChange={on => onChange({ ...value, on })} />
        {value.on && <PickField label="At" value={String(value.hour)} pairs={hours.map(h => [String(h), hourLabel(h) as string] as [string, string])} onChange={v => onChange({ ...value, hour: Number(v) })} />}
        {value.on && canEmail && <Tick label={dayNoteEmailLabel(true, address) as string} value={value.email} onChange={email => onChange({ ...value, email })} />}
        {value.on && !canEmail && <Body tone="muted">{dayNoteEmailLabel(false, '') as string}</Body>}
        {value.on && canEmail && value.email && !emailOn && <Body tone="muted">{NOTE_EMAIL_OFF as string}</Body>}
      </Card>
    </>
  );
}

export default function DailyNotes() {
  const { state, api, refreshMe } = useSession();
  const me = state.status === 'signedIn' ? state.me : null;
  const [form, setForm] = useState(() => notesStart(me ? me.employee : {}) as Both);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [said, setSaid] = useState('');
  if (!me) return <Redirect href="/" />;
  const canEmail = !!(me.email_configured && me.employee.email);
  const emailOn = emailIsOn(me.employee) as boolean;
  const save = async () => {
    setBusy(true); setProblem('');
    try { await api('/me/preferences', { method: 'PUT', body: notesDraft(form, canEmail) }); await refreshMe(); setSaid(notesSaid(form) as string); }
    catch (e) { setProblem(e instanceof Error ? e.message : 'Something went wrong. Try again.'); }
    setBusy(false);
  };
  if (said) return <Screen centered><Title>{said}</Title><Button onPress={() => router.back()}>Done</Button></Screen>;
  return (
    <Screen>
      <Title>{NOTES_TITLE as string}</Title>
      <NoteSection title="Morning note" about={DAY_NOTE_ABOUT as string} switchLabel={DAY_NOTE_SWITCH as string} hours={DAY_NOTE_HOURS as number[]} value={form.morning}
        onChange={morning => setForm(f => ({ ...f, morning }))} canEmail={canEmail} address={me.employee.email} emailOn={emailOn} />
      <NoteSection title="Evening note" about={EVE_NOTE_ABOUT as string} switchLabel={EVE_NOTE_SWITCH as string} hours={EVE_NOTE_HOURS as number[]} value={form.evening}
        onChange={evening => setForm(f => ({ ...f, evening }))} canEmail={canEmail} address={me.employee.email} emailOn={emailOn} />
      {(form.morning.on || form.evening.on) && <Body tone="muted">{DAY_NOTE_WHERE as string}</Body>}
      <Problem>{problem}</Problem>
      <Button onPress={() => { void save(); }} busy={busy}>Save</Button>
      <Button kind="plain" onPress={() => router.back()} disabled={busy}>Cancel</Button>
    </Screen>
  );
}
