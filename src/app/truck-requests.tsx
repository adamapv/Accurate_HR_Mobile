// Truck requests: ask the office for a truck (a pick up or a drop off), and see where each request is up to. The request lands in the office's To plan list and the job's
// project manager is told; the person never picks a driver or a day. The form opens on a button that loads the job they are scheduled on (the job, and its site address as the
// drop off). What may be sent, the words and where a request is up to are the web app's own rules (shared/task-core.js). A request needs signal: nothing is queued, and what was
// typed stays so it can be sent again, which the Worker counts once (client_ref). ?request=1 opens the form at once (from Home's button).
import { useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { addDays, canRequestTruck, fillFromJob, jobWords, loadableJobs, loadText, NOTES_MAX, placeOf, PLACE_MAX, REQUEST_WORDS as R, requestCancellable, requestDraft, requestProblem, requestStart, requestStatusWords, requestTone, routeWords, sentWords, swapPlaces, taskTitle, TITLE_MAX, dayWords } from '@shared/task-core.js';
import { filterJobs } from '@shared/pickers-core.js';
import { useSession } from '@/lib/session';
import { useRead } from '@/lib/use-read';
import { localToday } from '@/lib/dates';
import { AddressField } from '@/address-field';
import { ChooseField, WhenField, type Option } from '@/pickers';
import { Body, Button, Card, Empty, Field, Heading, Notice, Pill, Problem, Screen, Title } from '@/ui';

type Form = ReturnType<typeof requestStart> & Record<string, string | number | null>;
type SchedRow = { company_id: string; job_id: string; job_name?: string | null; work_date: string; activity?: boolean; site_address?: string | null; site_lat?: number | null; site_lng?: number | null };
type Job = { id: string; company_id: string; name: string | null; customer_name?: string | null; site_name?: string | null };
type Req = { id: string; status: string; cant_at?: string | null; task_date?: string | null; wanted_on?: string | null; title?: string; from_place?: string; to_place?: string; job_id?: string | null };
const sendRef = () => `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`.slice(0, 64);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? '' : '.');

export default function TruckRequests() {
  const { state } = useSession();
  const { request } = useLocalSearchParams<{ request?: string }>();
  const [asking, setAsking] = useState(!!request);
  const allowed = state.status === 'signedIn' && canRequestTruck(state.me.access);
  const feed = useRead<{ rows: Req[] }>(allowed ? '/tasks/requests/mine' : null);
  const { api } = useSession();
  const [problem, setProblem] = useState('');
  const [said, setSaid] = useState('');
  if (state.status !== 'signedIn') return <Redirect href="/" />;
  if (!allowed) return <Screen><Title>{R.screen}</Title><Empty icon="lock-closed-outline">Your access level does not include truck requests.</Empty></Screen>;
  const rows = feed.data?.rows || [];
  const cancel = (row: Req) => Alert.alert('Cancel this request?', `“${taskTitle(row) as string}” will not be planned.`, [{ text: 'Keep it', style: 'cancel' }, { text: R.cancel, style: 'destructive', onPress: () => { void (async () => {
    setProblem(''); setSaid('');
    try { await api(`/tasks/requests/${encodeURIComponent(row.id)}/cancel`, { method: 'POST', body: {} }); setSaid(R.cancelled); await feed.reload(); }
    catch (e) { setProblem(e instanceof Error ? e.message : 'Something went wrong. Try again.'); }
  })(); } }]);
  if (asking) return <Ask onClose={() => setAsking(false)} onSent={() => { void feed.reload(); }} />;
  return (
    <Screen>
      <Title>{R.screen}</Title>
      <Body tone="muted">Ask the office for a truck: a pick up or a drop off. The job’s project manager is told and puts it on a driver’s day.</Body>
      <Button icon="car-outline" onPress={() => setAsking(true)}>{R.button}</Button>
      {!!said && <Notice tone="ok">{said}</Notice>}
      <Problem>{problem || feed.error}</Problem>
      <Heading>{R.mine}</Heading>
      {!feed.data ? (feed.error ? null : <Body tone="muted">Loading…</Body>) : rows.length === 0 ? <Empty icon="car-outline">{R.noMine}</Empty> : rows.map(row => (
        <Card key={row.id}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}><Body strong>{taskTitle(row) as string}</Body></View>
            <Pill tone={requestTone(row) as 'warn'}>{requestStatusWords(row) as string}</Pill>
          </View>
          {!!(routeWords(row) as string) && <Body tone="muted">{routeWords(row) as string}</Body>}
          {!!row.job_id && <Body tone="muted">{jobWords(row) as string}</Body>}
          {!!row.wanted_on && <Body tone="muted">{`${R.wanted_on} ${dayWords(row.wanted_on) as string}`}</Body>}
          {requestCancellable(row) && <Button kind="plain" icon="close" onPress={() => cancel(row)}>{R.cancel}</Button>}
        </Card>
      ))}
    </Screen>
  );
}

function Ask({ onClose, onSent }: { onClose: () => void; onSent: () => void }) {
  const { api } = useSession();
  const today = localToday();
  const [form, setForm] = useState<Form>(() => ({ ...(requestStart() as Form), client_ref: sendRef() }));
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState('');
  const [problem, setProblem] = useState('');
  const [sent, setSent] = useState<{ request: Req; told?: { pm?: string; count?: number } } | null>(null);
  const jobs = useRead<{ rows: Job[] }>('/jobs');
  const sched = useRead<{ rows: SchedRow[] }>(`/schedule/mine?from=${today}&to=${addDays(today, 1) as string}`);
  const load = loadableJobs(sched.data?.rows, today) as { when: string; rows: SchedRow[] };
  const set = (k: string, v: string | number | null) => setForm(f => ({ ...f, [k]: v }));
  const loadJob = async (r: SchedRow) => {
    let row = r;
    if (!String(r.site_address || '').trim()) {
      setLoading(`${r.company_id}:${r.job_id}`);
      try { const c = await api<{ site_address?: string; site_lat?: number; site_lng?: number }>(`/jobs/${encodeURIComponent(r.company_id)}/${encodeURIComponent(r.job_id)}/contact`); row = { ...r, site_address: c.site_address, site_lat: c.site_lat, site_lng: c.site_lng }; }
      catch { /* loads without an address */ }
      setLoading('');
    }
    setForm(f => fillFromJob(f, row) as Form);
  };
  const send = async () => {
    const bad = requestProblem(form, today) as string;
    if (bad) return setProblem(cap(bad));
    setProblem(''); setBusy(true);
    try { const r = await api<{ request: Req; told?: { pm?: string; count?: number } }>('/tasks/request', { method: 'POST', body: requestDraft(form) }); setSent(r); onSent(); }
    catch (e) { setProblem(e instanceof Error && /signal|network|offline/i.test(e.message) ? R.needsSignal : e instanceof Error ? e.message : 'Something went wrong. Try again.'); }
    setBusy(false);
  };
  if (sent) {
    return (
      <Screen>
        <Title>{R.title}</Title>
        <Notice tone="ok">{sentWords(sent.told) as string}</Notice>
        <Card>
          <Body strong>{taskTitle(sent.request) as string}</Body>
          {!!(routeWords(sent.request) as string) && <Body tone="muted">{routeWords(sent.request) as string}</Body>}
          {!!sent.request.job_id && <Body tone="muted">{jobWords(sent.request) as string}</Body>}
          {!!sent.request.wanted_on && <Body tone="muted">{`${R.wanted_on} ${dayWords(sent.request.wanted_on) as string}`}</Body>}
        </Card>
        <Button onPress={onClose}>Done</Button>
      </Screen>
    );
  }
  const list = jobs.data?.rows || [];
  const jobOptions: Option<Job>[] = list.map(j => ({ key: `${j.company_id}:${j.id}`, title: `#${j.id} ${j.name || ''}`.trim(), detail: [j.customer_name, j.site_name].filter(Boolean).join(' · '), item: j }));
  const searchJobs = (q: string) => { const by = new Map(jobOptions.map(o => [o.item, o])); return (filterJobs(list, q) as Job[]).map(j => by.get(j)!).filter(Boolean); };
  const chosen = list.find(j => `${j.company_id}:${j.id}` === form.job_key);
  const place = (k: 'from' | 'to', label: string) => (
    <AddressField label={label} value={String(form[`${k}_place`] || '')} maxLength={PLACE_MAX as number}
      onChange={v => setForm(f => ({ ...f, [`${k}_place`]: v, [`${k}_lat`]: null, [`${k}_lng`]: null }))}
      onPick={a => setForm(f => ({ ...f, [`${k}_place`]: placeOf(a) as string, [`${k}_lat`]: (a.home_lat as number) ?? null, [`${k}_lng`]: (a.home_lng as number) ?? null }))} />
  );
  return (
    <Screen>
      <Title>{R.title}</Title>
      <Body tone="muted">The job’s project manager is told, and puts it on a driver’s day.</Body>
      {!sched.data && !sched.error ? <Body tone="muted">Looking for your job…</Body> : load.rows.length === 0 ? <Body tone="muted">{R.noJob}</Body>
        : load.rows.map(r => {
          const key = `${r.company_id}:${r.job_id}`, on = form.job_key === key;
          return <Button key={key} kind={on ? 'plain' : 'primary'} icon={on ? 'checkmark' : undefined} busy={loading === key} onPress={() => { void loadJob(r); }}>{`${load.when === 'tomorrow' ? `${R.tomorrow}: ` : ''}${on ? `${R.loaded}: ` : `${R.load} `}${loadText(r) as string}`}</Button>;
        })}
      <Field label={R.what} value={String(form.title || '')} onChangeText={v => set('title', v)} maxLength={TITLE_MAX as number} placeholder={R.whatHint} />
      {place('from', R.from)}
      {place('to', R.to)}
      <Button kind="plain" icon="swap-vertical" onPress={() => setForm(f => swapPlaces(f) as Form)}>{R.swap}</Button>
      <ChooseField<Job> label={R.job} placeholder={jobs.data ? 'Choose the job (optional)' : 'Loading jobs…'} value={chosen ? `#${chosen.id} ${chosen.name || ''}`.trim() : ''} options={jobOptions} search={searchJobs}
        onChoose={j => setForm(f => fillFromJob(f, { company_id: j.company_id, job_id: j.id, site_address: '' }) as Form)} />
      {!!form.job_key && <Button kind="plain" onPress={() => set('job_key', '')}>Take the job off</Button>}
      <WhenField label={R.wanted} mode="date" value={String(form.wanted_on || '')} minDate={today} onChange={v => set('wanted_on', v)} placeholder={R.wantedHint} />
      <Field label={R.notes} value={String(form.notes || '')} onChangeText={v => set('notes', v)} maxLength={NOTES_MAX as number} multiline placeholder={R.notesHint} />
      <Problem>{problem}</Problem>
      <Button onPress={() => { void send(); }} busy={busy}>{R.send}</Button>
      <Button kind="plain" onPress={onClose} disabled={busy}>Cancel</Button>
    </Screen>
  );
}
