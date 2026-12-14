// Bookings (More): the week of bookings, the board of what is still open, one booking with every action it allows, and, for whoever books others, making and changing one.
// Which bookings show, what each person may do to one, every word and what each action sends are the web Field view's own (shared/booking-core.js). Postpone, Mark done and the visit
// notes go through the outbox like Home's Mark done, so they wait on the phone with no signal; the rest needs signal and shows the Worker's own words when it refuses.
import { useEffect, useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { ACTION_SAID, BOOKING_WORDS, LANES, actionBody, actionButtons, actionPath, bookingActions, bookingDraft, bookingFacts, bookingTitle, boardRows, cardFoot, cardTags, cardWhen, clashLine, clashQuery, declinedRows, detailWhen, durationChoices,
  durationLabel, attendingChoices, cleanTypes, typeNew, TYPE_COLOURS, TYPES_SAVED, addFilesLabel, canAddFile, filesFullWords, formPickJob, formOf, formProblem, formStart, formType, formWho, isStart, mondayOf, moveBody, moveStart, moveTitle, queuedDraft, reasonPrompt, rowsFor, rowsOn, savedWords, startOf, statusPill, submitLabel,
  toScheduleCount, visitBody, visitChanged, visitHint, wouldSuit, addDays, weekDays, weekRange, dayWords, problemSentence, typesStart, VISIT_SAVED } from '@shared/booking-core.js';
import { can } from '@shared/access.js';
import { findJob } from '@shared/field-core.js';
import { openFile } from '@/lib/open-file';
import { useSession } from '@/lib/session';
import { uploadPhoto } from '@/lib/upload';
import { useJobStars } from '@/lib/use-job-stars';
import { JobField, type PickJob } from '@/job-pick';
import { useRead } from '@/lib/use-read';
import { localToday } from '@/lib/dates';
import { ChooseField, WhenField } from '@/pickers';
import { Body, Button, Card, Choice, Field, Heading, Loading, Notice, Pill, Problem, Screen, Title, Toggle, type Tone } from '@/ui';

type Person = { id: string; name: string; position?: string | null };
type File = { key: string; name: string };
type Row = { id: string; employee_id: string; title: string | null; starts_at: string; duration_mins: number; company_id: string | null; job_id: string | null; site_name: string | null; address: string | null; customer_name: string | null;
  contact_name: string | null; contact_phone: string | null; contact_email: string | null; notes: string | null; files: File[]; status: string; decision_note: string | null; done_how: string | null; created_by: string | null;
  created_by_name: string | null; employee_name: string | null; job_name: string | null; job_display_name: string | null; pm_id: string | null; pm_name: string | null; visit_notes: string | null; visit_files: File[]; previous_start: string | null;
  wanted: string | null; type_id: string | null; type_name: string | null; type_colour: string | null; people: Person[] | null };
type Week = { from: string; to: string; me: string; everyone: boolean; can_book: boolean; takes: boolean; staff: Person[]; people: Person[]; rows: Row[] };
type Board = { me: string; everyone: boolean; can_book: boolean; takes: boolean; people: Person[]; rows: Row[] };
type BType = { id: string; name: string; colour: string; default_mins: number; active: number | boolean };
type Form = Omit<ReturnType<typeof formStart>, 'people_ids' | 'files'> & { people_ids: string[]; files: File[] };
type Acts = ReturnType<typeof bookingActions>;
const W = BOOKING_WORDS as Record<string, string>;
const tone = (t: string): Tone => (t === 'ok' || t === 'warn' || t === 'danger' || t === 'info' ? t : 'neutral');
const say = (e: unknown) => (e instanceof Error && e.message ? e.message : 'That did not work. Try again.');

export default function Bookings() {
  const { state, api, offline, changed } = useSession();
  const today = localToday();
  const [mode, setMode] = useState<'week' | 'board'>('week');
  const [monday, setMonday] = useState(mondayOf(today) as string);
  const [who, setWho] = useState('');
  const [open, setOpen] = useState<Row | null>(null);
  const [form, setForm] = useState<{ row: Row | null; start: Form } | null>(null);
  const [editTypes, setEditTypes] = useState(false);
  const [said, setSaid] = useState('');
  const days = weekDays(monday) as string[];
  const { id: openId } = useLocalSearchParams<{ id?: string }>();   // opened from a booking on Home: just that one, for anyone who may see it
  const one = useRead<{ booking: Row }>(openId ? `/bookings/${encodeURIComponent(openId)}` : null);
  const week = useRead<Week>(!openId && mode === 'week' ? `/bookings?from=${days[0]}&to=${days[6]}` : null);
  const board = useRead<Board>(!openId && mode === 'board' ? '/bookings/board' : null);
  const types = useRead<{ rows: BType[] }>(openId ? null : '/booking-types');
  if (state.status !== 'signedIn') return null;
  const me = state.me, access = me.access;
  if (openId) {
    if (!one.data) return <Screen><Title>{W.screen}</Title>{one.error ? <Problem>{one.error}</Problem> : <Loading />}</Screen>;
    return <Detail row={one.data.booking} me={me.employee.id} access={access} today={today} offline={offline} api={api} onChange={async () => { await one.reload(); changed(); }} onEdit={() => {}} onClose={() => router.back()} />;
  }
  const data = (mode === 'week' ? week.data : board.data) as (Week | Board) | undefined;
  const read = mode === 'week' ? week : board;
  const reload = async () => { await read.reload(); changed(); };
  const rows = rowsFor(data?.rows || [], who) as Row[];
  const people = data?.people || [];
  const canBook = !!data?.can_book;
  const offered = typesStart(types.data?.rows || []) as { id: string; name: string; default_mins: number }[];

  if (editTypes) return <TypesEditor start={(types.data?.rows || []).filter(t => t.active)} onDone={async () => { setEditTypes(false); setSaid(TYPES_SAVED as string); await types.reload(); }} onCancel={() => setEditTypes(false)} />;
  if (form) return <BookingForm row={form.row} start={form.start} staff={week.data?.staff || []} people={people} offered={offered} today={today}
    onDone={async (text) => { setForm(null); setOpen(null); setSaid(text); await reload(); }} onCancel={() => setForm(null)} />;
  if (open) {
    const live = (data?.rows || []).find(r => r.id === open.id) || open;
    return <Detail row={live} me={me.employee.id} access={access} today={today} offline={offline} api={api}
      onChange={async (text) => { setSaid(text); await reload(); }} onEdit={() => setForm({ row: live, start: formOf(live) as Form })} onClose={() => setOpen(null)} />;
  }

  const card = (r: Row) => {
    const pill = statusPill(r) as { label: string; tone: string };
    return (
      <Card key={r.id}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <View style={{ flex: 1 }}><Body strong>{bookingTitle(r) as string}</Body></View>
          <Pill tone={tone(pill.tone)}>{pill.label}</Pill>
        </View>
        <Body tone="muted">{cardWhen(r) as string}</Body>
        {!!(wouldSuit(r) as string) && <Body tone="muted">{wouldSuit(r) as string}</Body>}
        {!!(cardFoot(r, !!data?.everyone) as string) && <Body tone="muted">{cardFoot(r, !!data?.everyone) as string}</Body>}
        <View style={{ flexDirection: 'row', gap: 6 }}>{(cardTags(r) as string[]).map(x => <Pill key={x} tone="info">{x}</Pill>)}</View>
        <Button kind="plain" onPress={() => setOpen(r)}>Open</Button>
      </Card>
    );
  };

  return (
    <Screen>
      <Title>{W.screen}</Title>
      <Choice options={[{ key: 'week', label: 'Week' }, { key: 'board', label: W.board }]} value={mode} onChange={setMode} />
      {people.length > 1 && <ChooseField<Person | null> label="Who" placeholder="Everyone" value={people.find(p => p.id === who)?.name || ''} options={[{ key: 'all', title: 'Everyone', item: null }, ...people.map(p => ({ key: p.id, title: p.name, item: p as Person | null }))]} onChoose={p => setWho(p?.id || '')} />}
      {canBook && <Button icon="add" onPress={() => setForm({ row: null, start: formStart({ employee_id: people.length === 1 ? people[0].id : who, starts_at: startOf(today, 9 * 60) }) as Form })}>{W.add}</Button>}
      {can(access, 'company_setup', 'edit') && <Button kind="plain" icon="color-palette-outline" onPress={() => setEditTypes(true)}>Booking types</Button>}
      {!!said && <Notice tone="ok">{said}</Notice>}
      {read.offlineAt !== null && <Notice tone="warn" icon="cloud-offline-outline">No signal. Showing what was saved.</Notice>}
      <Problem>{read.error}</Problem>
      {!data ? (read.error ? null : <Loading />) : mode === 'week' ? (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button kind="plain" icon="chevron-back" onPress={() => setMonday(addDays(monday, -7) as string)}>Previous</Button></View>
            <View style={{ flex: 1 }}><Button kind="plain" onPress={() => setMonday(mondayOf(today) as string)}>This week</Button></View>
            <View style={{ flex: 1 }}><Button kind="plain" icon="chevron-forward" onPress={() => setMonday(addDays(monday, 7) as string)}>Next</Button></View>
          </View>
          <Heading>{weekRange(days) as string}</Heading>
          {toScheduleCount(rows) > 0 && <Notice tone="warn">{`${toScheduleCount(rows)} waiting for a time. See the Board.`}</Notice>}
          {days.map(d => {
            const list = rowsOn(rows, d) as Row[];
            return list.length === 0 ? null : <View key={d} style={{ gap: 8 }}><Heading>{dayWords(d) as string}</Heading>{list.map(card)}</View>;
          })}
          {(rowsOn(rows, days[0]) as Row[]).length + days.slice(1).reduce((n, d) => n + (rowsOn(rows, d) as Row[]).length, 0) === 0 && <Body tone="muted">{W.none}</Body>}
          {(declinedRows(rows) as Row[]).length > 0 && <><Heading>{`${W.postponed}: waiting for a new time`}</Heading>{(declinedRows(rows) as Row[]).map(card)}</>}
        </>
      ) : (
        (() => {
          const lanes = boardRows(rows) as Record<string, Row[]>;
          return (LANES as string[][]).map(([lane, label]) => <View key={lane} style={{ gap: 8 }}><Heading>{`${label} · ${lanes[lane].length}`}</Heading>{lanes[lane].map(card)}</View>);
        })()
      )}
    </Screen>
  );
}

function Detail({ row, me, access, today, offline, api, onChange, onEdit, onClose }: { row: Row; me: string; access: unknown; today: string; offline: ReturnType<typeof useSession>['offline']; api: ReturnType<typeof useSession>['api'];
  onChange: (said: string) => Promise<void>; onEdit: () => void; onClose: () => void }) {
  const acts = bookingActions(row, me, access) as Acts;
  const facts = bookingFacts(row, row.employee_id !== me) as { meta: string; lines: { label: string; value: string }[]; notes: string; rescheduled: string; decision: { label: string; note: string } | null; tel: string; map: string };
  const buttons = actionButtons(row, acts) as { key: string; label: string; kind: string }[];
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [reason, setReason] = useState<{ action: 'postpone' | 'cancel' } | null>(null);
  const [note, setNote] = useState('');
  const [moving, setMoving] = useState(false);
  const [mv, setMv] = useState(moveStart(row, today) as string);
  const [mins, setMins] = useState(row.duration_mins || 60);
  const [notes, setNotes] = useState(row.visit_notes || '');
  const [vfiles, setVfiles] = useState<File[]>(row.visit_files || []);
  const pill = statusPill(row) as { label: string; tone: string };
  const { sessionId } = useSession();
  const view = (kind: 'files' | 'visit-files', n: number, f: File) => run(async () => { await openFile(sessionId(), `/bookings/${encodeURIComponent(row.id)}/${kind}/${n}`, f.name); return ''; });
  const run = async (fn: () => Promise<string>) => { setBusy(true); setProblem(''); try { const t = await fn(); if (t) await onChange(t); } catch (e) { setProblem(say(e)); } setBusy(false); };
  const post = (action: string, text: string) => run(async () => { await api(actionPath(row, action), { method: 'POST', body: actionBody(action, note) }); setReason(null); setNote(''); return text; });
  const queue = (action: 'postpone' | 'done', text: string) => run(async () => { await offline.submit(queuedDraft(row, action, actionBody(action, note)) as never); setReason(null); setNote(''); return text; });
  const press = (key: string) => {
    if (key === 'edit') return onEdit();
    if (key === 'move' || key === 'schedule') return setMoving(true);
    if (key === 'postpone' || key === 'cancel') return setReason({ action: key });
    if (key === 'done') return Alert.alert('Mark this booking done?', '', [{ text: 'Cancel', style: 'cancel' }, { text: W.done, onPress: () => { void queue('done', (ACTION_SAID as Record<string, string>).done); } }]);
    if (key === 'reopen') return void post('reopen', (ACTION_SAID as Record<string, string>).reopen);
  };
  const prompt = reason ? reasonPrompt(row, me, reason.action) as { title: string; label: string; required: boolean; confirmLabel: string } : null;
  return (
    <Screen>
      <Title>{bookingTitle(row) as string}</Title>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Body strong>{detailWhen(row) as string}</Body><Pill tone={tone(pill.tone)}>{pill.label}</Pill></View>
        {!!facts.meta && <Body tone="muted">{facts.meta}</Body>}
        {facts.lines.map(l => <Body key={l.label}><Body strong>{`${l.label}: `}</Body>{l.value}</Body>)}
        {!!facts.notes && <Notice tone="info">{facts.notes}</Notice>}
        {!!facts.rescheduled && <Body tone="muted">{facts.rescheduled}</Body>}
        {facts.decision && <Notice tone="warn">{`${facts.decision.label}${facts.decision.note}`}</Notice>}
        {(row.files || []).map((f, n) => <Button key={f.key} kind="plain" icon="document-outline" disabled={busy} onPress={() => { void view('files', n, f); }}>{`Open ${f.name}`}</Button>)}
        {!!facts.tel && <Button kind="plain" icon="call-outline" onPress={() => { void Linking.openURL(facts.tel).catch(() => {}); }}>Call</Button>}
        {!!facts.map && <Button kind="plain" icon="map-outline" onPress={() => { void Linking.openURL(facts.map).catch(() => {}); }}>Map</Button>}
      </Card>
      <Problem>{problem}</Problem>
      {moving && (
        <Card>
          <Heading>{moveTitle(row) as string}</Heading>
          <WhenField label="Day" mode="date" value={mv.slice(0, 10)} onChange={d => setMv(`${d}T${mv.slice(11, 16) || '09:00'}`)} />
          <WhenField label="Time" mode="time" step={15} value={mv.slice(11, 16)} onChange={t => setMv(`${mv.slice(0, 10)}T${t}`)} />
          <ChooseField<number> label="How long" placeholder="Choose" value={durationLabel(mins) as string} options={(durationChoices(mins) as number[]).map(m => ({ key: String(m), title: durationLabel(m) as string, item: m }))} onChoose={setMins} />
          <Button busy={busy} disabled={!(isStart(mv) as boolean)} onPress={() => { void run(async () => { const r = await api<{ booking: Row }>(`/bookings/${encodeURIComponent(row.id)}`, { method: 'PUT', body: moveBody(mv, mins) }); setMoving(false); return `${isStart(row.starts_at) ? 'Moved to' : 'Booked for'} ${dayWords(r.booking.starts_at.slice(0, 10))}`; }); }}>Save</Button>
          <Button kind="plain" onPress={() => setMoving(false)}>Cancel</Button>
        </Card>
      )}
      {reason && prompt && (
        <Card>
          <Heading>{prompt.title}</Heading>
          <Field label={prompt.label} value={note} onChangeText={setNote} multiline />
          <Button kind="danger" busy={busy} disabled={prompt.required && !note.trim()} onPress={() => { void (reason.action === 'postpone' ? queue('postpone', (ACTION_SAID as Record<string, string>).postpone) : post('cancel', (ACTION_SAID as Record<string, string>).cancel)); }}>{prompt.confirmLabel}</Button>
          <Button kind="plain" onPress={() => setReason(null)}>Back</Button>
        </Card>
      )}
      {!moving && !reason && buttons.map(b => <Button key={b.key} kind={b.kind === 'primary' ? 'primary' : b.kind === 'danger' ? 'danger' : 'plain'} disabled={busy} onPress={() => press(b.key)}>{b.label}</Button>)}
      {acts.visit && (
        <Card>
          <Heading>{W.visit}</Heading>
          <Field label="What you found and did" value={notes} onChangeText={setNotes} multiline />
          {(row.visit_files || []).map((f, n) => <Button key={f.key} kind="plain" icon="document-outline" disabled={busy} onPress={() => { void view('visit-files', n, f); }}>{`Open ${f.name}`}</Button>)}
          <FilesBox files={vfiles} onChange={setVfiles} what="visit" onProblem={setProblem} />
          <Body tone="muted">{visitHint(true) as string}</Body>
          <Button busy={busy} disabled={!(visitChanged(row, notes, vfiles) as boolean)} onPress={() => { void run(async () => { await offline.submit(queuedDraft(row, 'visit', visitBody(notes, vfiles)) as never); return VISIT_SAVED as string; }); }}>Save</Button>
        </Card>
      )}
      <Button kind="plain" onPress={onClose}>Back to bookings</Button>
    </Screen>
  );
}

// The photos on a booking or on a visit's write-up: each is sent to the Worker first and named by the key that comes back; up to the shared limit. A photo needs signal.
function FilesBox({ files, onChange, what, onProblem }: { files: File[]; onChange: (f: File[]) => void; what: 'booking' | 'visit'; onProblem: (why: string) => void }) {
  const { api, sessionId } = useSession();
  const [busy, setBusy] = useState(false);
  const add = async (camera: boolean) => {
    onProblem('');
    if (!(canAddFile(files) as boolean)) return onProblem(filesFullWords(what) as string);
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return onProblem(camera ? 'Allow the camera to take a photo.' : 'Allow access to your photos to add one.');
    const shot = camera ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (shot.canceled || !shot.assets?.[0]) return;
    setBusy(true);
    try {
      const a = shot.assets[0], name = a.fileName || `photo-${files.length + 1}.jpg`;
      const key = await uploadPhoto(api, sessionId(), a.uri, a.mimeType || 'image/jpeg', '/documents/upload-url', name);
      onChange([...files, { key, name }]);
    } catch (e) { onProblem(say(e)); }
    setBusy(false);
  };
  return (
    <View style={{ gap: 8 }}>
      {files.map(f => (
        <View key={f.key} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <View style={{ flex: 1 }}><Body numberOfLines={1}>{f.name}</Body></View>
          <Button kind="plain" onPress={() => onChange(files.filter(x => x.key !== f.key))}>Remove</Button>
        </View>
      ))}
      {(canAddFile(files) as boolean) && (
        <>
          <Button kind="plain" icon="camera-outline" busy={busy} onPress={() => { void add(true); }}>Take a photo</Button>
          <Button kind="plain" icon="images-outline" busy={busy} disabled={busy} onPress={() => { void add(false); }}>{addFilesLabel(files) as string}</Button>
        </>
      )}
    </View>
  );
}

// The company's kinds of booking (a survey, an inspection): the whole list is saved at once, and one left off is kept, hidden. Only for a level that may change the company's setup.
function TypesEditor({ start, onDone, onCancel }: { start: BType[]; onDone: () => Promise<void>; onCancel: () => void }) {
  const { api } = useSession();
  const [list, setList] = useState<{ id: string | null; name: string; colour: string; default_mins: number }[]>(() => start.map(t => ({ id: t.id, name: t.name, colour: t.colour, default_mins: t.default_mins })));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const edit = (i: number, p: Partial<(typeof list)[number]>) => setList(l => l.map((t, n) => (n === i ? { ...t, ...p } : t)));
  const save = async () => {
    const clean = cleanTypes(list) as { types?: unknown[]; error?: string };
    if (clean.error) return setProblem(problemSentence(clean.error) as string);
    setBusy(true); setProblem('');
    try { await api('/booking-types', { method: 'PUT', body: { types: clean.types } }); await onDone(); } catch (e) { setProblem(say(e)); }
    setBusy(false);
  };
  return (
    <Screen>
      <Title>Booking types</Title>
      {list.map((t, i) => (
        <Card key={t.id || `new-${i}`}>
          <Field label="Name" value={t.name} onChangeText={v => edit(i, { name: v })} maxLength={40} />
          <ChooseField<string> label="Colour" placeholder="Choose" value={t.colour} options={(TYPE_COLOURS as string[]).map(c => ({ key: c, title: c, item: c }))} onChoose={c => edit(i, { colour: c })} />
          <ChooseField<number> label="Usually takes" placeholder="Choose" value={durationLabel(t.default_mins) as string} options={(durationChoices(t.default_mins) as number[]).map(m => ({ key: String(m), title: durationLabel(m) as string, item: m }))} onChoose={m => edit(i, { default_mins: m })} />
          <Button kind="plain" onPress={() => setList(l => l.filter((_, n) => n !== i))}>Take off the list</Button>
        </Card>
      ))}
      <Button kind="plain" icon="add" onPress={() => setList(l => [...l, typeNew(l) as (typeof list)[number]])}>Add a type</Button>
      <Problem>{problem}</Problem>
      <Button busy={busy} onPress={() => { void save(); }}>Save</Button>
      <Button kind="plain" onPress={onCancel}>Cancel</Button>
    </Screen>
  );
}

function BookingForm({ row, start, staff, people, offered, today, onDone, onCancel }: { row: Row | null; start: Form; staff: Person[]; people: Person[]; offered: { id: string; name: string; default_mins: number }[]; today: string; onDone: (said: string) => Promise<void>; onCancel: () => void }) {
  const { api } = useSession();
  const [f, setF] = useState<Form>(start);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [clash, setClash] = useState('');
  const stars = useJobStars(setProblem);
  const jobsRead = useRead<{ rows: PickJob[] }>('/jobs');
  const recent = useRead<{ rows: { company_id: string; job_id: string }[] }>('/job-cards/recent');
  const sched = useRead<{ rows: { company_id: string; job_id: string; work_date: string }[] }>(f.starts_at ? `/schedule/mine?from=${f.starts_at.slice(0, 10)}&to=${f.starts_at.slice(0, 10)}` : null);
  const jobs = jobsRead.data?.rows || [];
  const { state } = useSession();
  const companies = state.status === 'signedIn' ? ((state.me as { companies?: { id: string; name: string }[] }).companies || []) : [];
  const jobKey = String(f.job_key || '');
  const job = jobKey ? (findJob(jobs, jobKey.split(':')[0], jobKey.split(':').slice(1).join(':')) as PickJob | undefined) : undefined;
  const set = (p: Partial<Form>) => setF(x => ({ ...x, ...p }));
  const q = clashQuery(f, row?.id || 'none') as { employee_id: string; starts_at: string; duration_mins: number; except: string } | null;
  const key = q ? JSON.stringify(q) : '';
  useEffect(() => {
    if (!q) { setClash(''); return; }
    let live = true;
    void api<{ clashes: unknown[] }>(`/bookings/clashes?employee_id=${encodeURIComponent(q.employee_id)}&starts_at=${encodeURIComponent(q.starts_at)}&duration_mins=${q.duration_mins}&except=${encodeURIComponent(q.except)}`)
      .then(r => { if (live) setClash(r.clashes.length ? clashLine(r.clashes) as string : ''); }).catch(() => { if (live) setClash(''); });
    return () => { live = false; };
  }, [key]);
  const isNew = !row;
  const problemText = formProblem(f) as string;
  const save = async () => {
    setBusy(true); setProblem('');
    try {
      const body = bookingDraft(f);
      if (row) await api(`/bookings/${encodeURIComponent(row.id)}`, { method: 'PUT', body });
      else await api('/bookings', { method: 'POST', body });
      await onDone(savedWords(isNew, f.requested) as string);
    } catch (e) { setProblem(say(e)); }
    setBusy(false);
  };
    const text = (label: string, k: keyof Form, multiline = false) => <Field label={label} value={String(f[k] ?? '')} onChangeText={v => set({ [k]: v } as Partial<Form>)} multiline={multiline} autoCapitalize="sentences" />;
  return (
    <Screen>
      <Title>{row ? 'Change booking' : W.add}</Title>
      <ChooseField<Person> label="Who" placeholder="Choose who to book" value={people.find(p => p.id === f.employee_id)?.name || ''} options={people.map(p => ({ key: p.id, title: p.name, item: p }))} onChoose={p => set({ employee_id: p.id })} />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Body>Let them choose the time</Body><Toggle value={f.requested} onValueChange={v => setF(x => formWho(x, v, '', today) as Form)} accessibilityLabel="Let them choose the time" /></View>
        {f.requested ? text('When would suit', 'wanted') : (
          <>
            <WhenField label="Day" mode="date" value={f.starts_at.slice(0, 10)} onChange={d => set({ starts_at: `${d}T${f.starts_at.slice(11, 16) || '09:00'}` })} />
            <WhenField label="Time" mode="time" step={15} value={f.starts_at.slice(11, 16)} onChange={t => set({ starts_at: `${f.starts_at.slice(0, 10)}T${t}` })} />
          </>
        )}
        <ChooseField<number> label="How long" placeholder="Choose" value={durationLabel(f.duration_mins) as string} options={(durationChoices(f.duration_mins) as number[]).map(m => ({ key: String(m), title: durationLabel(m) as string, item: m }))} onChoose={m => set({ duration_mins: m })} />
        {!!clash && <Notice tone="warn">{clash}</Notice>}
      </Card>
      {offered.length > 0 && <ChooseField<{ id: string; name: string; default_mins: number }> label="Type" placeholder="Optional" value={offered.find(t => t.id === f.type_id)?.name || ''} options={offered.map(t => ({ key: t.id, title: `${t.name} · ${durationLabel(t.default_mins)}`, item: t }))} onChoose={t => setF(x => formType(x, offered, t.id) as Form)} />}
      {text('Title', 'title')}
      <JobField label="Job (optional)" jobs={jobs} companies={companies} scheduled={sched.data?.rows || []} recent={recent.data?.rows || []} stars={stars} job={job} loading={!jobsRead.data} onChoose={j => setF(x => formPickJob(x, j) as Form)} />
      {!!jobKey && <Button kind="plain" onPress={() => set({ job_key: '' })}>Take the job off</Button>}
      {text('Site', 'site_name')}
      {text('Address', 'address')}
      {text('Customer', 'customer_name')}
      {text('Contact name', 'contact_name')}
      {text('Contact phone', 'contact_phone')}
      {text('Contact email', 'contact_email')}
      {text('Notes', 'notes', true)}
      {(() => {
        const ch = attendingChoices(staff, f) as { attending: Person[]; addable: Person[] };
        return (
          <Card>
            <Heading>Also attending</Heading>
            {ch.attending.map(p => (
              <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flex: 1 }}><Body>{p.name}</Body></View>
                <Button kind="plain" onPress={() => set({ people_ids: f.people_ids.filter(id => id !== p.id) })}>Remove</Button>
              </View>
            ))}
            {ch.addable.length > 0 && <ChooseField<Person> label="Add someone" placeholder="Choose a person" value="" options={ch.addable.map(p => ({ key: p.id, title: p.name, item: p }))} search={q => ch.addable.filter(p => p.name.toLowerCase().includes(q.toLowerCase())).map(p => ({ key: p.id, title: p.name, item: p }))} onChoose={p => set({ people_ids: [...f.people_ids, p.id] })} />}
          </Card>
        );
      })()}
      <Card>
        <Heading>Photos and files</Heading>
        <FilesBox files={f.files as File[]} onChange={files => set({ files })} what="booking" onProblem={setProblem} />
      </Card>
      <Body tone="muted">They are told as soon as it is saved. Photos need signal.</Body>
      <Problem>{problem || (problemText ? problemSentence(problemText) as string : '')}</Problem>
      <Button busy={busy} disabled={!!problemText} onPress={() => { void save(); }}>{submitLabel(isNew, f.requested) as string}</Button>
      <Button kind="plain" onPress={onCancel}>Cancel</Button>
    </Screen>
  );
}
