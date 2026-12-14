// Adding, changing and removing a company event on the Calendar (POST /calendar/events, PUT and DELETE /calendar/events/:id), for a level the calendar's scope says may.
// Every rule (what the form opens with, what stops a save, what is sent, who can be picked, what is said after) is the web app's own, in shared/calendar-core.js.
// An event is a company-wide thing, so it needs signal: nothing here goes through the outbox, and the Worker's own words are shown when it refuses.
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { EVENT_KINDS, EVENT_REMOVED, EVENT_REMOVE_CONFIRM, eventAudienceOptions, eventBody, eventDepartments, eventFlip, eventPeopleShown, eventPickable, eventPickedText, eventPickStart, eventProblem, eventSaid, eventStart } from '@shared/calendar-core.js';
import { useRead } from '@/lib/use-read';
import { useSession } from '@/lib/session';
import { ChooseField, WhenField } from '@/pickers';
import { useTheme } from '@/theme';
import { Body, Button, Card, Choice, Field, Heading, Loading, Notice, Problem, Toggle, Touch } from '@/ui';

type Scope = Record<string, string | boolean | number[] | null>;
type Person = { id: string; name: string; department?: string | null; active?: number };
export type EventCopy = Record<string, unknown> & { id: string };
type Form = Omit<ReturnType<typeof eventStart>, 'audience_departments' | 'people_ids'> & { audience_departments: string[]; people_ids: string[] };
const ORG = '/org';
const EVENTS = '/calendar/events';

export function EventForm({ event, date, today, scope, onClose, onDone }: { event: EventCopy | null; date: string; today: string; scope: Scope; onClose: () => void; onDone: (said: string) => void }) {
  const t = useTheme();
  const { api } = useSession();
  const org = useRead<{ rows: Person[] }>(ORG);
  const [f, setF] = useState<Form>(() => eventStart(event, date, scope, today) as Form);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const set = (p: Partial<Form>) => setF(x => ({ ...x, ...p }));
  const people = org.data?.rows || [];
  const pickable = eventPickable(people, scope) as Person[];
  const departments = eventDepartments(people, scope) as string[];
  const audiences = eventAudienceOptions(scope, departments) as [string, string][];
  const isNew = !event;

  const run = async (work: () => Promise<string>) => {
    setBusy(true); setProblem('');
    try { onDone(await work()); } catch (e) { setProblem(e instanceof Error ? e.message : 'That did not work. Try again.'); }
    setBusy(false);
  };
  const save = () => {
    const why = eventProblem(f) as string;
    if (why) return setProblem(why);
    void run(async () => {
      const body = eventBody(f);
      const res = isNew ? await api<{ notified?: number }>(EVENTS, { method: 'POST', body }) : await api<{ notified?: number }>(`${EVENTS}/${event!.id}`, { method: 'PUT', body });
      return eventSaid(res, isNew) as string;
    });
  };
  const remove = () => {
    const c = EVENT_REMOVE_CONFIRM as { title: string; body: string; confirmLabel: string };
    Alert.alert(c.title, c.body, [{ text: 'Cancel', style: 'cancel' }, { text: c.confirmLabel, style: 'destructive', onPress: () => { void run(async () => { await api(`${EVENTS}/${event!.id}`, { method: 'DELETE' }); return EVENT_REMOVED as string; }); } }]);
  };

  return (
    <Card>
      <Heading>{isNew ? 'Add an event' : 'Change this event'}</Heading>
      <Field label="Title" value={f.title} onChangeText={v => set({ title: v })} maxLength={120} />
      <ChooseField<string> label="Kind" value={(EVENT_KINDS as string[][]).find(([k]) => k === f.kind)?.[1] || ''} placeholder="Choose" options={(EVENT_KINDS as string[][]).map(([k, l]) => ({ key: k, title: l, item: k }))} onChoose={k => set({ kind: k })} />
      <WhenField label="Starts" mode="date" value={f.start_date} onChange={d => setF(x => eventPickStart(x, d) as Form)} />
      <WhenField label="Ends" mode="date" value={f.end_date} minDate={f.start_date} onChange={d => set({ end_date: d })} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Body>All day</Body>
        <Toggle value={f.allDay} onValueChange={v => set({ allDay: v })} accessibilityLabel="All day" />
      </View>
      {!f.allDay && (
        <>
          <WhenField label="From" mode="time" value={f.start_time} onChange={v => set({ start_time: v })} />
          <WhenField label="To" mode="time" value={f.end_time} placeholder="No end time" onChange={v => set({ end_time: v })} />
        </>
      )}
      <Field label="Where" value={f.location} onChangeText={v => set({ location: v })} maxLength={120} />
      <Field label="Notes" value={f.notes} onChangeText={v => set({ notes: v })} multiline maxLength={1000} />
      <Heading>Who it is for</Heading>
      <Choice options={audiences.map(([k, label]) => ({ key: k, label }))} value={f.audience} onChange={v => set({ audience: v })} />
      {f.audience === 'departments' && departments.map(d => (
        <View key={d} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Body>{d}</Body>
          <Toggle value={f.audience_departments.includes(d)} onValueChange={() => set({ audience_departments: eventFlip(f.audience_departments, d) as string[] })} accessibilityLabel={d} />
        </View>
      ))}
      {f.audience === 'people' && (org.data ? (
        <View style={{ gap: 6 }}>
          <Body tone="muted">{eventPickedText(f.people_ids.length) as string}</Body>
          <Field label="Search people" value={q} onChangeText={setQ} autoCapitalize="none" />
          {(eventPeopleShown(pickable, q) as Person[]).slice(0, 40).map(p => {
            const on = f.people_ids.includes(p.id);
            return (
              <Touch key={p.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => set({ people_ids: eventFlip(f.people_ids, p.id) as string[] })}
                style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, borderRadius: 10, backgroundColor: on ? t.surface2 : 'transparent' }}>
                <Body strong={on}>{p.name}</Body>
                <Body tone="muted">{on ? 'Picked' : p.department || ''}</Body>
              </Touch>
            );
          })}
        </View>
      ) : org.error ? <Problem>{org.error}</Problem> : <Loading />)}
      <Heading>Tell them</Heading>
      <Choice options={[{ key: 'none', label: 'Nobody' }, { key: 'app', label: 'Bell' }, { key: 'all', label: 'Bell, push, email' }]} value={f.notify} onChange={v => set({ notify: v })} />
      <Notice tone="info">Nothing is sent unless you choose it here.</Notice>
      <Problem>{problem}</Problem>
      <Button busy={busy} onPress={save}>{isNew ? 'Add event' : 'Save'}</Button>
      {!isNew && <Button kind="danger" busy={busy} onPress={remove}>Remove event</Button>}
      <Button kind="plain" onPress={onClose}>Cancel</Button>
    </Card>
  );
}
