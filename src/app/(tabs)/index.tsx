// Home. Who is signed in, where the clock stands, Clock on, and the jobs published for the person today and tomorrow, each with its safety checks and Start.
// Start is held until the job's statements are signed on to and its start checklists ticked: the rule is the web app's own (shared/job-checks.js startGate), and
// nothing is held on a guess (only once what goes with the job has been read, for someone whose level has the Job safety area). The clock is read with the web Field view's own rules (shared/field-core.js) and written through
// the outbox (shared/offline-queue.js), so a clock-on with no signal is kept on the phone and sent once when the signal returns.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Alert, Text, View } from 'react-native';
import { router } from 'expo-router';
import { can } from '@shared/access.js';
import { WHOLE_DAY_WORDS, approvalKindsFor, approvalsWaiting, dayOffBanner, JOB_DOCS, showJobDocs, approvalWaitingRow, copySaid, TODO_DONE_SAID, todoDoneDraft, todoRows, dayCards, findJob, meAttention, homeScheduleRange, JOB_SYNC, jobSyncAdd, jobSyncBody, jobSyncMore, jobSyncSaid, onlyCostCentre, openCardState, planJobCard, restHoldText, SAME_AS, sameAsLabel, timeFromJobs , SITE_TAG_WORDS, siteTagRow, withSiteTag } from '@shared/field-core.js';
import { finishChecks, holdText, safetyJobKeys, startButton, startGate, startStep } from '@shared/job-checks.js';
import { applyToOpenCard, applyToRecent, applyToWeek, describe } from '@shared/offline-queue.js';
import { addDaysIso } from '@shared/pickers-core.js';
import { JobRow, type SchedRow } from '@/job-row';
import { JobSafety, type ForJobs } from '@/safety';
import { BookedToday, type StartParts } from '@/bookings';
import { hand } from '@/lib/handoff';
import { bookingJobKeys, bookingMay, keysOfPath, mergeKeys, startRowOf } from '@/lib/bookings-core';
import type { Draft } from '@/lib/offline-core';
import { useSession, type Me } from '@/lib/session';
import { ALLOWANCES_PENDING, ALLOWANCE_KIND } from '@/allowance-approvals';
import { useRead } from '@/lib/use-read';
import { useOutbox } from '@/lib/use-outbox';
import { useBookings } from '@/lib/use-bookings';
import { fmtDate, fmtMins, fmtTime, localNowHM, localNowQuarter, localToday, parseDay } from '@/lib/dates';
import { useDisplay, useTheme } from '@/theme';
import { orderForFocus } from '@shared/reading.js';
import { Body, Button, Card, Display, Empty, Heading, Hero, List, Notice, Panes, Pill, Problem, Row, Screen, Title } from '@/ui';
import { useWide } from '@/lib/layout';
import { OnboardingCard } from '@/onboarding-card';
import { CompanyNews } from '@/news';
import { SafeModeCard } from '@/safe-mode';
import { WeekHoursCard, WeekSchedule } from '@/week-parts';
import { AccountMenu } from '@/account-menu';
import { TodaysTasks } from '@/tasks';
import { screenFor } from '@/lib/links';
import { clearSiteTag, onSiteTag, tappedSiteTag } from '@/lib/site-tag';

// The shared rules are plain JavaScript, so what these two take and give back is spelled out here.
type Gate = { ready: boolean; held: boolean; outstanding: unknown[] };
const gateOf = startGate as unknown as (a: { job: unknown; swms: unknown[]; lists: unknown[]; queued: unknown[]; today: string }) => Gate;
const finishOf = finishChecks as unknown as (a: { job: unknown; lists: unknown[]; queued: unknown[]; today: string }) => { state: string }[];

type OpenCard = {
  card: { id: string; work_date: string; clock_on: string; job_id: string | null; company_id: string | null; job_label: string | null; activity_label: string | null } | null;
  night: { rest_hours: number; window: { start: string; end: string } } | null;
  recent?: unknown[];
};

export default function Home() {
  const { state } = useSession();
  // The tabs only open for someone signed in (see _layout.tsx).
  return state.status === 'signedIn' ? <SignedIn me={state.me} /> : null;
}

function SignedIn({ me }: { me: Me }) {
  const wide = useWide();
  const { api, offline, changed } = useSession();
  const theme = useTheme();
  const open = useRead<OpenCard>('/job-cards/open');
  const queued = useOutbox();
  const day0 = localToday();
  const bookings = useBookings(day0);   // Booked today: the person's own bookings, each with Start (at a job) and Mark done
  // The week's days for the week strip, always taking in today and tomorrow (the jobs with Start and their safety checks).
  const range = homeScheduleRange(day0) as { from: string; to: string };
  const sched = useRead<{ rows: SchedRow[] }>(`/schedule/mine?from=${range.from}&to=${range.to}`);
  const week = useRead<Record<string, unknown>>(`/timesheets/mine?date=${day0}`);
  const [copying, setCopying] = useState(false);
  const { focus } = useDisplay();   // One thing at a time: the job now and what is waiting, one at a time, in place of the full page
  const [showAll, setShowAll] = useState(false);
  const [skipped, setSkipped] = useState<string[]>([]);   // skipped for now: they go to the back, until the app is closed
  // What is waiting on the person: a pre-start or ute check due, a card still clocked on from before, days sent back, days to submit, tickets expiring.
  // What waits for the person's decision, for a level that approves leave, days of time or expense claims.
  const access = (me as unknown as { access: Record<string, unknown> }).access;
  const mayAllowances = can(access as never, 'allowances', 'approve');
  const mayApprove = (approvalKindsFor((area: string, need: string) => can(access as never, area, need as 'approve')) as unknown[]).length > 0;
  const dash = useRead<{ stats: Record<string, unknown> }>(mayApprove ? '/dashboard?lite=1' : null);
  const toApproveShared = approvalsWaiting(dash.data?.stats, (area: string, need: string) => can(access as never, area, need as 'approve')) as { rows: { kind: { key: string; one?: string; many?: string }; count: number }[]; total: number };
  // Allowances come from their own list (they are worked out from the week's time, not counted from a table), as on the web's Home.
  const allow = useRead<{ rows: unknown[] }>(mayAllowances ? ALLOWANCES_PENDING : null);
  const allowCount = mayAllowances ? allow.data?.rows?.length || 0 : 0;
  const toApprove = allowCount > 0 ? { rows: [...toApproveShared.rows, { kind: ALLOWANCE_KIND, count: allowCount }], total: toApproveShared.total + allowCount } : toApproveShared;
  // The to-dos: documents to sign, policies to read, onboarding tasks, safety actions and statements people on a job still have to sign on to.
  const todos = useRead<Record<string, unknown>>('/todos');
  const todo = todos.data ? (todoRows(todos.data) as { key: string; title: string; meta: string; href?: string; done?: { path: string; id: string } }[]) : [];
  const plant = useRead<{ rows: unknown[] }>('/plant/available');
  const quals = useRead<{ rows: { status: string }[] }>('/qualifications/mine');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 30000); return () => clearInterval(t); }, []);

  const today = localToday(), now = localNowHM();
  // The server's card with what is still waiting on this phone laid over it.
  const view = applyToOpenCard(open.data?.card || null, queued);
  const card = view.card as (NonNullable<OpenCard['card']> & { pending?: boolean }) | null;
  const clock = openCardState({ card, night: open.data?.night || null, recent: applyToRecent(open.data?.recent || [], queued), date: today, time: now });
  const failed = queued.filter(e => e.status === 'failed');
  // This week with what is still waiting on the phone counted in.
  const weekView = week.data ? (applyToWeek(week.data, queued, planJobCard) as Record<string, unknown>) : null;
  const last = (open.data as { last_card?: { work_date: string; day_cards?: number } | null } | undefined)?.last_card || null;
  const waiting = (meAttention({ week: weekView, plant: plant.data, quals: quals.data?.rows, gaps: null, today: day0, onSubmit: undefined }, { fmtDate, fmtHours: (n: number) => `${n.toFixed(1).replace(/\.0$/, '')}h` }) as
    { key: string; tone: string; title: string; meta: string; href?: string; cta?: string }[]).filter(a => a.tone !== 'info');
  // One thing at a time: what is waiting, as a single list (to approve first, then what is waiting on the person), the first not skipped shown.
  const tickOff = (r: { title: string; done?: { path: string; id: string } }) => { const target = r.done; if (target) Alert.alert(r.title, 'Mark this as done?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Done', onPress: () => {
    const d = todoDoneDraft(target) as { method: 'PUT'; path: string; body: object };
    setProblem('');
    void api(d.path, { method: d.method, body: d.body }).then(async () => { await todos.reload(); changed(); setProblem(''); }).catch(e => setProblem(e instanceof Error ? e.message : 'Something went wrong. Try again.'));
  } }]); };
  const openTodo = (r: { done?: { path: string; id: string }; href?: string; title: string }) => { const to = screenFor(r.href); if (r.done) tickOff(r); else if (to) router.push(to as never); };
  const focusAll = [
    ...toApprove.rows.map(r => { const w = approvalWaitingRow(r) as { title: string; meta: string }; return { key: `approve-${r.kind.key}`, tone: 'warn', title: w.title, meta: w.meta, cta: 'Review', go: () => router.push({ pathname: '/approvals', params: { kind: r.kind.key } }) }; }),
    ...todo.map(r => ({ key: `todo-${r.key}`, tone: 'warn', title: r.title, meta: r.meta, cta: r.done ? 'Mark done' : 'Open', go: () => openTodo(r) })),
    ...waiting.map(a => { const to = screenFor(a.href); return { key: a.key, tone: a.tone, title: a.title, meta: a.meta, cta: a.cta || 'Open', go: () => { if (to) router.push(to as never); else if (a.key === 'submit') router.push('/week'); } }; }),
  ];
  const focusItems = orderForFocus(focusAll, day0) as typeof focusAll;
  const focusItem = focusItems.find(i => !skipped.includes(i.key)) || null;
  // A public holiday or an RDO today (the hours go at the holiday rate, or the day is logged as the RDO): said above the clock, as the web Field view says it.
  const dayOffToday = (['holiday', 'rdo'] as const).flatMap(kind => {
    const day = ((week.data?.[kind === 'holiday' ? 'holidays' : 'rdos'] as { date: string; name: string }[] | undefined) || []).find(x => x.date === today);
    const b = day ? (dayOffBanner(kind, day, null, '') as { strong: string; rest: string }) : null;
    return b ? [{ kind, text: `${b.strong}${b.rest}` }] : [];
  });
  const noTimeToday = !!weekView && (dayCards(weekView, today) as unknown[]).length === 0;
  // People whose job time comes from AccurateJobs do not clock on here.
  const fromJobs = timeFromJobs(me.employee, today) as boolean;
  const loaded = open.data !== undefined || !!card;

  // The statements and checklists on the jobs listed here, for someone whose level has the Job safety area; nobody else is asked.
  const canSafety = can(me.access, 'job_safety');
  // The jobs a booking offers Start on are read with the schedule's, so a booking is never a way round the safety checks.
  const bookedJobs = bookingJobKeys(bookings.rows.filter(b => bookingMay(b, bookings.me, me.access).start));
  // A site tag the phone was tapped on: the Worker says what it is (only for a level with Site tags), and its job is drawn as a row of today's schedule,
  // so its safety checks and Start are the scheduled job's own.
  const tagId = useSyncExternalStore(onSiteTag, tappedSiteTag);
  const canTag = can(me.access, 'site_tags');
  const tagRead = useRead<{ tag: { id: string; company_id: string; job_id: string; job_name: string | null; site_address: string | null; label: string | null } }>(canTag && tagId ? `/site-tags/${encodeURIComponent(tagId)}` : null);
  const tagRow = (tagId && tagRead.data?.tag?.id === tagId ? siteTagRow(tagRead.data.tag, today, sched.data?.rows || []) : null) as (SchedRow & { scheduled: boolean }) | null;
  const todays = withSiteTag((sched.data?.rows || []).filter(r => r.work_date === today), tagRow) as SchedRow[];
  const keys = mergeKeys(safetyJobKeys(tagRow && !tagRow.scheduled ? [...(sched.data?.rows || []), tagRow] : sched.data?.rows, card, today, addDaysIso(today, 1)) as string, bookedJobs);
  const forJobs = useRead<ForJobs>(canSafety && keys ? `/job-safety/for-jobs?jobs=${keys}` : null);
  const readKeys = keysOfPath(forJobs.readPath);   // the jobs the safety read on show was made for: Start is held only for a job it covers
  const jobs = useRead<{ rows: { id: string; company_id: string; sections: { id: string; cost_centres: { id: string }[] }[] }[] }>('/jobs');
  // Each statement is fetched once while there is signal, so it can be read and signed on to with none.
  useEffect(() => {
    for (const list of Object.values(forJobs.data?.jobs || {})) for (const x of list) {
      const path = `/job-safety/swms/${x.id}/versions/${x.version}`;
      if (!offline.recall(path)) void api(path).then(v => offline.remember(path, v)).catch(() => {});
    }
  }, [forJobs.data, api, offline]);
  const [starting, setStarting] = useState('');
  // Chat sits at the top of Home, as it sits in the top bar on the web, for a level with the Chat area.
  const canChat = can(me.access, 'chat');
  const canPo = can(me.access, 'purchase_orders', 'edit'), seesPos = can(me.access, 'purchase_orders'), canTruck = can(me.access, 'truck_requests');
  const jobDocs = showJobDocs(me) as boolean;   // a folder is shared with this person (GET me documents_shared); nobody else is offered a button that leads nowhere
  const unread = useRead<{ unread: number }>(canChat ? '/chat/unread' : null);
  const canSync = !!(me as unknown as { simpro_jobs_available?: boolean }).simpro_jobs_available;

  // What goes with Start on one job: its safety checks, why Start is held if it is, and Start. A scheduled job and a booking at a job use this one, so a booking is never a way round the checks.
  const startParts = (r: { company_id: string | null; job_id: string; job_name: string | null }, tomorrow: boolean): StartParts => {
    const co = r.company_id || '';
    const key = `${co}:${r.job_id}`, ref = { company_id: co, job_id: r.job_id, label: `#${r.job_id} ${r.job_name || ''}`.trim() };
    const swms = forJobs.data?.jobs?.[key] || [], lists = forJobs.data?.checks?.[key] || [];
    const onThis = !!card && String(card.job_id) === String(r.job_id) && String(card.company_id || '') === String(co);
    const gate = !tomorrow && forJobs.data && readKeys.includes(key) ? gateOf({ job: ref, swms, lists, queued, today }) : null;
    const held = !!gate && !gate.ready, note = !onThis ? (holdText(gate) as string) : '';
    const job = findJob(jobs.data?.rows || [], co, r.job_id);
    const btn = startButton({ onIt: onThis, card, held, rest: clock.rest, restText: clock.rest ? restHoldText(clock.rest, today, fmtDate) : '', busy: !!starting, loaded }) as { label: string; disabled: boolean; title: string };
    const start = async () => {
      const step = startStep({ row: r, only: onlyCostCentre(job), hasJob: !!job, card, now: { date: localToday(), time: localNowQuarter() } }) as { form?: unknown; clockOn?: { job_label: string } & Record<string, unknown> };
      if (step.form) return router.push({ pathname: '/job-card', params: { init: hand(step.form) } });
      setStarting(key); setProblem('');
      const { job_label, ...body } = step.clockOn!;
      const at = { work_date: localToday(), clock_on: localNowQuarter() };
      try {
        const sent = await offline.submit({ kind: 'clock-on', method: 'POST', path: '/job-cards', body: { ...at, ...body }, local_card: { ...at, ...body, job_label, source: 'clock' } } as Draft);
        if (sent.outcome === 'sent') await open.reload();
        changed();
      } catch (e) { setProblem(e instanceof Error ? e.message : 'Something went wrong. Try again.'); }
      setStarting('');
    };
    return {
      safety: <JobSafety job={ref} swms={swms} lists={tomorrow ? [] : lists} queued={queued} today={today} keys={keys}
        showFinish={onThis || finishOf({ job: ref, lists, queued, today }).some(c => c.state !== 'todo')} />,
      controls: (
        <>
          {!!note && <Notice tone={gate?.held ? 'danger' : 'warn'}>{note}</Notice>}
          {!tomorrow && !fromJobs && (
            <>
              <Button icon={onThis ? undefined : 'play-circle-outline'} onPress={() => { void start(); }} busy={starting === key} disabled={btn.disabled} kind={onThis || card ? 'plain' : 'primary'}>{btn.label}</Button>
              {btn.disabled && !onThis && !note && !!btn.title && <Body tone="muted">{btn.title}</Body>}
            </>
          )}
        </>
      ),
    };
  };

  // One scheduled job: its details, its safety checks, why Start is held if it is, and Start.
  const jobRow = (r: SchedRow, tomorrow: boolean) => {
    const key = `${r.company_id}:${r.job_id}`;
    if (r.activity) return <JobRow key={`${r.work_date}:${key}`} row={r} />;
    const parts = startParts(r, tomorrow);
    return (
      <JobRow key={`${r.work_date}:${key}`} row={r}>
        {parts.safety}
        {parts.controls}
        {canPo && <Button kind="plain" icon="receipt-outline" onPress={() => router.push({ pathname: '/raise-po', params: { job: key } })}>Raise PO</Button>}
      </JobRow>
    );
  };

  // Same as <day>: the last day's cards copied onto today. It needs signal (the phone cannot see what the copy would make), and then shows the day.
  const sameAsLast = async () => {
    setCopying(true); setProblem('');
    try {
      const r = await api<{ copied: number; skipped: string[]; from: string }>('/job-cards/copy', { method: 'POST', body: { to_date: today } });
      const said = copySaid(r, today, fmtDate) as { text: string; tone: string };
      await Promise.all([open.reload(), week.reload()]);
      changed();
      if (said.tone !== 'ok') setProblem(said.text);
      if (r.copied) router.push({ pathname: '/day-review', params: { date: today } });
    } catch (e) { setProblem(e instanceof Error ? `${e.message} ${SAME_AS.needsSignal}` : (SAME_AS.needsSignal as string)); }
    setCopying(false);
  };

  // Sync jobs: the company's open jobs read from simPRO again, so a job made there a minute ago is here for a job card or a PO. It needs signal.
  const [syncing, setSyncing] = useState(false);
  const [synced, setSynced] = useState('');
  const syncJobs = async () => {
    if (syncing) return;
    setSyncing(true); setSynced('');
    try {
      let total: Record<string, number> = {};
      const companies = (me as unknown as { companies?: { id: string }[] }).companies || [];
      for (const c of companies.length ? companies : [{ id: '' }]) {
        for (let i = 0, first = true; i < (JOB_SYNC.max as number); i++, first = false) {
          const d = await api<Record<string, unknown>>('/jobs/refresh', { method: 'POST', body: jobSyncBody(c, first) });
          total = jobSyncAdd(total, d) as Record<string, number>;
          if (!jobSyncMore(d)) break;
        }
      }
      setSynced((jobSyncSaid(total) as { text: string }).text);
      changed(true);
    } catch (e) { setSynced(e instanceof Error && e.message ? e.message : (JOB_SYNC.failed as string)); }
    setSyncing(false);
  };

  const clockOn = async () => {
    setBusy(true); setProblem('');
    const at = { work_date: localToday(), clock_on: localNowQuarter() };
    try {
      const r = await offline.submit({ kind: 'clock-on', method: 'POST', path: '/job-cards', body: at, local_card: { ...at, job_label: null, source: 'clock' } });
      if (r.outcome === 'sent') await open.reload();
      changed();   // every screen reads again: the strip above the tabs and the notification show the clock too
    } catch (e) { setProblem(e instanceof Error ? e.message : 'Something went wrong. Try again.'); }
    setBusy(false);
  };

  const menuPart = (
    <>
      {(seesPos || canChat || canSync || canTruck || jobDocs) && (
        <List>
          {canChat && <Row icon="chatbubbles-outline" tint="violet" title="Chat" sub={unread.data && unread.data.unread > 0 ? `${unread.data.unread > 99 ? '99+' : unread.data.unread} unread` : 'Message the office and your crew'}
            right={unread.data && unread.data.unread > 0 ? <Pill tone="info">{unread.data.unread > 99 ? '99+' : String(unread.data.unread)}</Pill> : undefined} onPress={() => router.push('/chats')} last={!seesPos && !canSync && !canTruck && !jobDocs} />}
          {seesPos && <Row icon="receipt-outline" tint="violet" title="Purchase orders" sub="Raise one, and see yours" onPress={() => router.push('/pos')} last={!canSync && !canTruck && !jobDocs} />}
          {canTruck && <Row icon="car-outline" tint="amber" title="Request a truck" sub="A pick up or a drop off, from the office" onPress={() => router.push('/truck-requests?request=1')} last={!canSync && !jobDocs} />}
          {jobDocs && <Row icon="folder-outline" tint="blue" title={(JOB_DOCS as { button: string }).button} sub="The company’s shared folders" onPress={() => router.push('/shared-docs')} last={!canSync} />}
          {canSync && <Row icon="sync-outline" tint="teal" title={(syncing ? JOB_SYNC.busy : JOB_SYNC.label) as string} sub={synced || 'A job just made in simPRO shows up here'} onPress={() => { void syncJobs(); }} last />}
        </List>
      )}
    </>
  );
  const dayOffPart = (
    <>
      {dayOffToday.map(d => <Notice key={d.kind} tone="info" icon={d.kind === 'holiday' ? 'sunny-outline' : 'home-outline'}>{d.text}</Notice>)}
    </>
  );
  const heroPart = (
    <>
      <Hero tone={card && clock.sameDay ? 'ok' : 'accent'}>
        {!loaded ? <Body tone="muted">{open.error ? '' : 'Loading…'}</Body>
          : card && clock.sameDay ? (
            <>
              <Pill tone="ok">On the clock since {card.clock_on}</Pill>
              <Display>{fmtMins(clock.elapsed)}</Display>
              {!!(card.job_label || card.activity_label) && <Body tone="muted">{card.job_label || card.activity_label}</Body>}
              {card.pending && <Notice tone="info" icon="cloud-upload-outline">Saved on your phone. It’s sent when you have signal.</Notice>}
              <Button icon="stop-circle-outline" onPress={() => router.push({ pathname: '/job-card', params: { id: card.id } })}>Clock off</Button>
              <Button kind="plain" icon="swap-horizontal-outline" onPress={() => router.push({ pathname: '/job-card', params: { id: card.id, edit: '1' } })}>{card.job_id || card.activity_label ? 'Change job' : 'Pick job'}</Button>
            </>
          ) : card ? (
            <>
              <Notice tone="danger">{`Still clocked on from ${fmtDate(card.work_date)}.`}</Notice>
              <Button onPress={() => router.push({ pathname: '/job-card', params: { id: card.id } })}>Enter your clock-off time</Button>
            </>
          )
          : fromJobs ? <Body tone="muted">Your job time is recorded in AccurateJobs.</Body>
          : (
            <>
              <Pill tone="neutral">{view.clockedOff ? 'Clocked off' : 'Not on the clock'}</Pill>
              {view.clockedOff && <Body tone="muted">Saved on your phone until you have signal.</Body>}
              {clock.rest && <Notice tone="danger">{restHoldText(clock.rest, today, fmtDate) as string}</Notice>}
              <Button icon="play-circle-outline" onPress={clockOn} busy={busy} disabled={!!clock.rest}>{`Clock on · ${localNowQuarter()}`}</Button>
              <Button kind="plain" icon="add-circle-outline" onPress={() => router.push('/job-card')} disabled={busy}>Add time</Button>
              {last && noTimeToday && <Button kind="plain" icon="copy-outline" onPress={() => { void sameAsLast(); }} busy={copying} disabled={busy}>{sameAsLabel(last, fmtDate) as string}</Button>}
            </>
          )}
        <Problem>{problem || open.error}</Problem>
      </Hero>
    </>
  );
  const tasksPart = (
    <>
      {/* A driver's tasks for the day, right under the clock (nothing shows for anyone else, and it shows in One thing at a time too). */}
      <TodaysTasks today={today} />
    </>
  );
  const failedBoxPart = (
    <>
      {failed.length > 0 && (
        <Card>
          <Notice tone="danger">{failed.length === 1 ? 'Something saved on your phone couldn’t be sent' : `${failed.length} things saved on your phone couldn’t be sent`}</Notice>
          {failed.map(e => (
            <View key={e.id} style={{ gap: 8 }}>
              <Body>{describe(e)}</Body>
              <Body tone="muted">{e.error}</Body>
              <Button kind="plain" onPress={() => { offline.retry(e.id); void offline.replay().then(() => open.reload()); }}>Try again</Button>
              <Button kind="plain" onPress={() => { offline.discard(e.id); }}>Discard</Button>
            </View>
          ))}
        </Card>
      )}
    </>
  );
  const bookedPart = (
    <>
      {/* The bookings the office has made for the person today, with Start and Mark done (nothing shows when there are none). */}
      <BookedToday bookings={bookings} access={me.access} startFor={b => (bookingMay(b, bookings.me, me.access).start ? startParts(startRowOf(b), false) : null)} />
    </>
  );
  const focusBoxPart = (
    <>
      {focus && !showAll && (
        <>
          <Heading>Next for you</Heading>
          {focusItem
            ? (
              <Card>
                <Pill tone={focusItem.tone === 'danger' ? 'danger' : 'warn'}>{focusItems.length > 1 ? `1 of ${focusItems.length}` : 'Waiting on you'}</Pill>
                <Body strong>{focusItem.title}</Body>
                <Body tone="muted">{focusItem.meta}</Body>
                <Button onPress={focusItem.go}>{focusItem.cta}</Button>
                {focusItems.length > 1 && <Button kind="plain" onPress={() => setSkipped(k => (k.length + 1 >= focusItems.length ? [] : [...k, focusItem.key]))}>Skip for now</Button>}
              </Card>
            )
            : <Empty icon="checkmark-done-outline">Nothing is waiting on you.</Empty>}
          <Button kind="plain" onPress={() => setShowAll(true)}>Show everything</Button>
        </>
      )}
      {focus && showAll && <Button kind="plain" icon="eye-off-outline" onPress={() => { setShowAll(false); setSkipped([]); }}>One thing at a time</Button>}
    </>
  );
  const newsPart = <CompanyNews />;
  const onboardPart = <OnboardingCard first={me.employee.name.split(/\s+/)[0]} />;
  const approvePart = (
    <>
      {(!focus || showAll) && toApprove.rows.length > 0 && (
        <>
          <Heading>To approve</Heading>
          <List>
            {toApprove.rows.map((r, i) => {
              const row = approvalWaitingRow(r) as { title: string; meta: string };
              return <Row key={r.kind.key} icon="checkmark-done-outline" tint="amber" title={row.title} sub={row.meta} right={<Pill tone="warn">Review</Pill>} onPress={() => router.push({ pathname: '/approvals', params: { kind: r.kind.key } })} last={i === toApprove.rows.length - 1} />;
            })}
          </List>
        </>
      )}
    </>
  );
  const waitingPart = (
    <>
      {(!focus || showAll) && waiting.length > 0 && (
        <>
          <Heading>Waiting on you</Heading>
          <List>
            {waiting.map((a, i) => {
              const to = screenFor(a.href);
              return <Row key={a.key} icon={a.tone === 'danger' ? 'alert-circle-outline' : 'flag-outline'} tint={a.tone === 'danger' ? 'pink' : 'amber'} title={a.title} sub={a.meta}
                right={<Pill tone={a.tone === 'danger' ? 'danger' : 'warn'}>{a.cta || 'Open'}</Pill>} onPress={to ? () => router.push(to as never) : a.key === 'submit' ? () => router.push('/week') : undefined} last={i === waiting.length - 1} />;
            })}
          </List>
        </>
      )}
    </>
  );
  const todoPart = (
    <>
      {(!focus || showAll) && todo.length > 0 && (
        <>
          <Heading>To do</Heading>
          <List>
            {todo.map((r, i) => (
              <Row key={r.key} icon={r.done ? 'checkbox-outline' : 'document-text-outline'} tint="violet" title={r.title} sub={r.meta} right={<Pill tone="neutral">{r.done ? 'Mark done' : 'Open'}</Pill>} onPress={() => openTodo(r)} last={i === todo.length - 1} />
            ))}
          </List>
        </>
      )}
    </>
  );
  // The tag that was tapped: its job when it is not already on today's list, or why it could not be opened, in the Worker's own words.
  const tagPart = !tagId || !canTag ? null : (
    <>
      <Heading>{SITE_TAG_WORDS.section as string}</Heading>
      {tagRead.error && !tagRow ? <Notice tone="warn">{tagRead.error}</Notice>
        : !tagRow ? <Body tone="muted">{SITE_TAG_WORDS.loading as string}</Body>
        : !tagRow.scheduled ? jobRow(tagRow, false) : null}
      {!!tagRow && <Body tone="muted">{SITE_TAG_WORDS.from as string}</Body>}
      <Button kind="plain" icon="close-outline" onPress={clearSiteTag}>Close the site tag</Button>
    </>
  );
  const schedPart = (
    <>
      <Heading>Scheduled today</Heading>
      {!sched.data ? <Body tone="muted">{sched.error || 'Loading…'}</Body>
        : todays.length === 0 ? <Empty icon="calendar-outline">Nothing published for you today.</Empty>
        : todays.map(r => jobRow(r, false))}
      {(!focus || showAll) && !!sched.data && sched.data.rows.some(r => r.work_date === addDaysIso(today, 1)) && (
        <>
          <Heading>Tomorrow</Heading>
          {sched.data.rows.filter(r => r.work_date === addDaysIso(today, 1)).map(r => jobRow(r, true))}
        </>
      )}
    </>
  );
  const weekSchedPart = (
    <>
      {(!focus || showAll) && (
        <>
          <Heading>This week’s schedule</Heading>
          <WeekSchedule rows={sched.data?.rows} today={today} loading={!sched.data && !sched.error} />
          {can(me.access, 'schedule_day') && <Button kind="plain" icon="people-outline" onPress={() => router.push('/whole-day')}>{WHOLE_DAY_WORDS.link as string}</Button>}
        </>
      )}
    </>
  );
  const hoursPart = (
    <>
      {(!focus || showAll) && !fromJobs && (
        <>
          <Heading>This week’s hours</Heading>
          <WeekHoursCard week={weekView} expected={Number(me.employee.expected_weekly_hours) || 38} fromJobs={false} today={today} onSubmit={() => router.push('/week')} />
        </>
      )}
    </>
  );

  return (
    <Screen panes>
      <SafeModeCard />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.accent2, fontSize: 13.5, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 2 }}>{parseDay(today).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
          <Title>Hi {me.employee.name.split(/\s+/)[0]}</Title>
          <Body tone="muted">{me.company.company_name}{me.access_level ? ` · ${me.access_level}` : ''}</Body>
        </View>
        <AccountMenu name={me.employee.name} detail={[me.company.company_name, me.access_level, me.employee.email].filter(Boolean).join(' · ')} />
      </View>
      {open.offlineAt !== null && <Notice tone="warn" icon="cloud-offline-outline">{`No signal. Showing what was saved at ${fmtTime(open.offlineAt)}.`}</Notice>}
      {wide ? (
        <Panes
          main={<>{dayOffPart}{heroPart}{tagPart}{tasksPart}{schedPart}{weekSchedPart}{hoursPart}</>}
          side={<>{failedBoxPart}{menuPart}{bookedPart}{focusBoxPart}{newsPart}{onboardPart}{approvePart}{waitingPart}{todoPart}</>} />
      ) : (
        <>{menuPart}{dayOffPart}{heroPart}{tagPart}{tasksPart}{failedBoxPart}{bookedPart}{focusBoxPart}{newsPart}{onboardPart}{approvePart}{waitingPart}{todoPart}{schedPart}{weekSchedPart}{hoursPart}</>
      )}

    </Screen>
  );
}
