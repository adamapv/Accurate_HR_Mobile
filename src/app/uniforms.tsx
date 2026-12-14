// My uniforms: what the person has been given, what is still to be confirmed, everything they have been given, and Take from the stockroom for the things the office has marked
// for staff to take themselves. What a line is called and which items can be taken are the web Field view's own rules (shared/uniform-core.js); what is read and sent is in
// src/lib/uniforms-core.ts. A take needs signal (the shelf has to be live), and whether it is inside the item's rules is the Worker's to say: its words are shown as they come.
// Asking for uniform, the person's own requests (and taking one back) and confirming receipt are here too. Whether an ask is inside an item's rules is the Worker's: it answers with the words,
// and the person says why and sends it again for their manager to decide.
import { useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { Redirect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { can } from '@shared/access.js';
import { API_URL } from '@/lib/config';
import { fmtDateTime, fmtTime } from '@/lib/dates';
import { useSession } from '@/lib/session';
import { useRead } from '@/lib/use-read';
import { CONFIRM_STATEMENT } from '@shared/uniform-core.js';
import { askBody, askedWords, askOptions, confirmBody, confirmWhy, issueFrom, lineStateTone, lineStateWords, mayCancel, outsideRules, requestLineWords, REQUEST_REASONS, stageTone, stageWords, type AskOption, type MyRequest, issueWords, lineWords, makeRef, MAX_REQUEST_LINES, MAX_REQUEST_QTY, newLine, pictureUri, saysAsk, takeBody, takeOptions, UNIFORM_PATHS, waiting, type Issue, type OnPerson, type Shop, type TakeLine, type TakeOption } from '@/lib/uniforms-core';
import { ChooseField, type Option } from '@/pickers';
import { useTheme } from '@/theme';
import { Body, Button, Card, Choice, Empty, Field, Heading, Notice, Pill, Problem, Screen, Title, type Tone } from '@/ui';

// An item's picture, fetched with the person's own session. With none, or when it cannot be fetched, a shirt stands in.
function Picture({ item, version, name, size = 52 }: { item?: string; version?: string | null; name: string; size?: number }) {
  const t = useTheme();
  const { sessionId } = useSession();
  const [failed, setFailed] = useState(false);
  const box = { width: size, height: size, borderRadius: 12, backgroundColor: t.surface2, alignItems: 'center' as const, justifyContent: 'center' as const, overflow: 'hidden' as const };
  if (!item || !version || failed) return <View style={box}><Ionicons name="shirt-outline" size={size * 0.5} color={t.dim} /></View>;
  const sid = sessionId();
  return (
    <View style={box}>
      <Image accessibilityLabel={name} source={{ uri: pictureUri(API_URL, item, version), headers: sid ? { Authorization: `Bearer ${sid}` } : undefined }} style={{ width: size, height: size }} resizeMode="cover" onError={() => setFailed(true)} />
    </View>
  );
}

export default function Uniforms() {
  const { state } = useSession();
  const allowed = state.status === 'signedIn' && can(state.me.access, 'uniforms');
  const person = useRead<OnPerson>(allowed ? UNIFORM_PATHS.person : null);
  const requests = useRead<{ rows: MyRequest[] }>(allowed ? UNIFORM_PATHS.requests : null);
  const [mode, setMode] = useState<'list' | 'take' | 'ask'>('list');
  const [said, setSaid] = useState('');
  const [showAll, setShowAll] = useState(false);
  if (state.status !== 'signedIn') return <Redirect href="/" />;
  if (!allowed) return <Screen><Title>My uniforms</Title><Empty icon="lock-closed-outline">Your access level does not include uniforms.</Empty></Screen>;
  const reloadAll = () => { void person.reload(); void requests.reload(); };
  if (mode === 'take') return <Take onClose={() => setMode('list')} onTaken={() => { setSaid('Taken: it is on your list.'); reloadAll(); }} onAsk={() => setMode('ask')} />;
  if (mode === 'ask') return <Ask onClose={() => setMode('list')} onSent={t => { setSaid(t); reloadAll(); }} />;
  const mine = requests.data?.rows || [];
  const data = person.data, unconfirmed = waiting(data?.issues);
  return (
    <Screen>
      <Title>My uniforms</Title>
      {person.offlineAt !== null && <Notice tone="warn" icon="cloud-offline-outline">{`No signal. Showing what was saved at ${fmtTime(person.offlineAt)}.`}</Notice>}
      {!!said && <Notice tone="ok">{said}</Notice>}
      <Problem>{person.error}</Problem>
      <Button icon="add-circle-outline" onPress={() => { setSaid(''); setMode('ask'); }}>Ask for uniform</Button>
      <Button kind="plain" icon="shirt-outline" onPress={() => { setSaid(''); setMode('take'); }}>Take from the stockroom</Button>
      {!data ? (person.error ? null : <Body tone="muted">Loading…</Body>) : (
        <>
          {unconfirmed.length > 0 && (
            <>
              <Heading>Confirm you received these</Heading>
              <Card>
                {unconfirmed.map(i => <Confirm key={i.id} issue={i} onDone={() => { setSaid('Thank you, that’s confirmed.'); reloadAll(); }} />)}
              </Card>
            </>
          )}
          <Heading>What you have</Heading>
          {data.holdings.length === 0 ? <Empty icon="shirt-outline">You haven’t been issued any uniform.</Empty> : (
            <Card>
              {data.holdings.map(h => (
                <View key={h.variant_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Picture item={h.item_id} version={h.picture} name={h.item_name} size={52} />
                  <View style={{ flex: 1 }}><Body strong>{lineWords(h)}</Body></View>
                </View>
              ))}
            </Card>
          )}
          {mine.length > 0 && (
            <>
              <Heading>Your requests</Heading>
              {(showAll ? mine : mine.slice(0, 6)).map(r => <MyRequestCard key={r.id} r={r} onChanged={() => { setSaid('Request taken back.'); reloadAll(); }} />)}
              {mine.length > 6 && !showAll && <Button kind="plain" onPress={() => setShowAll(true)}>{`Show all ${mine.length}`}</Button>}
            </>
          )}
          {data.issues.length > 0 && (
            <>
              <Heading>Everything you’ve been given</Heading>
              {data.issues.map(i => (
                <Card key={i.id}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <View style={{ flex: 1 }}><Body strong>{fmtDateTime(i.created_at)}</Body></View>
                    {i.acknowledged_at ? <Pill tone="ok">Confirmed</Pill> : <Pill tone="warn">Waiting for you to confirm</Pill>}
                  </View>
                  <Body tone="muted">{issueWords(i)}</Body>
                  {!!issueFrom(i) && <Body tone="muted">{issueFrom(i)}</Body>}
                </Card>
              ))}
            </>
          )}
        </>
      )}
    </Screen>
  );
}

// Take from the stockroom: only what can be taken, with how many are free on the shelf. Needs signal; the Worker counts a send repeated after a dropped answer once (client_ref).
function Take({ onClose, onTaken, onAsk }: { onClose: () => void; onTaken: () => void; onAsk: () => void }) {
  const { api } = useSession();
  const shop = useRead<Shop>(UNIFORM_PATHS.shop);
  const [lines, setLines] = useState<TakeLine[]>(() => [newLine()]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [ask, setAsk] = useState(false);
  const sent = useRef<{ key: string; ref: string } | null>(null);
  const options = takeOptions(shop.data);
  const byVariant = new Map(options.map(o => [o.variant_id, o]));
  const refFor = () => { const key = JSON.stringify(lines.map(l => [l.variant_id, l.qty])); if (sent.current?.key !== key) sent.current = { key, ref: makeRef() }; return sent.current.ref; };
  const set = (key: string, patch: Partial<TakeLine>) => setLines(ls => ls.map(l => (l.key === key ? { ...l, ...patch } : l)));
  const choices: Option<TakeOption>[] = options.map(o => ({ key: o.variant_id, title: o.label, detail: `${o.free} free`, item: o }));
  const search = (q: string) => { const w = q.trim().toLowerCase(); return choices.filter(c => c.title.toLowerCase().includes(w)); };
  const send = async () => {
    const made = takeBody(lines, options, refFor());
    if ('error' in made) return setProblem(made.error);
    setProblem(''); setAsk(false); setBusy(true);
    try {
      await api(UNIFORM_PATHS.take, { method: 'POST', body: made.body });
      sent.current = null;
      onTaken(); onClose();
      return;
    } catch (e) {
      const message = e instanceof Error ? e.message : '';
      setProblem(/No connection/i.test(message) ? 'Taking from the stockroom needs signal. Try again when you have some.' : message || 'Something went wrong. Try again.');
      setAsk(saysAsk(message));
      void shop.reload();   // what is on the shelf may have changed
    }
    setBusy(false);
  };
  return (
    <Screen>
      <Title>Take from the stockroom</Title>
      <Body tone="muted">For the things you can take yourself. They go on your list as soon as you press Take it, and it needs signal.</Body>
      {!shop.data ? (shop.error ? <Problem>{shop.error}</Problem> : <Body tone="muted">Loading…</Body>)
        : options.length === 0 ? <Empty icon="shirt-outline">Nothing you can take yourself is on the shelf right now.</Empty>
        : (
          <>
            {lines.map((l, i) => {
              const o = byVariant.get(l.variant_id);
              return (
                <Card key={l.key}>
                  <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                    {!!o && <Picture item={o.item_id} version={o.picture} name={o.item_name} size={48} />}
                    <View style={{ flex: 1 }}>
                      <ChooseField<TakeOption> label={i === 0 ? 'What are you taking?' : `Item ${i + 1}`} placeholder="Choose an item" value={o ? `${o.label} · ${o.free} free` : ''} options={choices} search={search} onChoose={c => set(l.key, { variant_id: c.variant_id })} />
                    </View>
                  </View>
                  <Field label="How many" value={l.qty} onChangeText={v => set(l.key, { qty: v.replace(/[^0-9]/g, '').slice(0, 2) })} keyboardType="number-pad" maxLength={2} />
                  {lines.length > 1 && <Button kind="plain" icon="close" onPress={() => setLines(ls => ls.filter(x => x.key !== l.key))}>Take this off</Button>}
                </Card>
              );
            })}
            {lines.length < MAX_REQUEST_LINES && <Button kind="plain" icon="add" onPress={() => setLines(ls => [...ls, newLine()])}>Add another item</Button>}
            <Body tone="muted">{`Up to ${MAX_REQUEST_QTY} of one item at a time.`}</Body>
            <Problem>{problem}</Problem>
            {ask && <Button kind="plain" icon="add-circle-outline" onPress={onAsk}>Ask for it instead</Button>}
            <Button icon="checkmark" onPress={() => { void send(); }} busy={busy}>Take it</Button>
          </>
        )}
      <Button kind="plain" onPress={onClose} disabled={busy}>Cancel</Button>
    </Screen>
  );
}

// Confirming that something issued to the person was received: their full name, as the web does.
function Confirm({ issue, onDone }: { issue: Issue; onDone: () => void }) {
  const { api } = useSession();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const ref = useRef(makeRef());
  const send = async () => {
    const why = confirmWhy(name);
    if (why) return setProblem(`${why}.`);
    setProblem(''); setBusy(true);
    try { await api(UNIFORM_PATHS.confirm(issue.id), { method: 'POST', body: confirmBody(name, ref.current) }); onDone(); return; }
    catch (e) { setProblem(e instanceof Error && /No connection/i.test(e.message) ? 'Confirming needs signal. Try again when you have some.' : e instanceof Error ? e.message : 'Something went wrong. Try again.'); }
    setBusy(false);
  };
  return (
    <View style={{ gap: 8 }}>
      <Body strong>{fmtDateTime(issue.created_at)}</Body>
      <Body tone="muted">{issueWords(issue)}</Body>
      <Body tone="muted">{CONFIRM_STATEMENT as string}</Body>
      <Field label="Your full name" value={name} onChangeText={setName} autoCapitalize="words" />
      <Problem>{problem}</Problem>
      <Button icon="checkmark-circle-outline" onPress={() => { void send(); }} busy={busy}>Confirm receipt</Button>
    </View>
  );
}

// One of the person's own requests: where it has got to, what it is for, and Take it back while that can still be done.
function MyRequestCard({ r, onChanged }: { r: MyRequest; onChanged: () => void }) {
  const { api } = useSession();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [sure, setSure] = useState(false);
  const cancel = async () => {
    setBusy(true); setProblem('');
    try { await api(UNIFORM_PATHS.cancel(r.id), { method: 'POST', body: {} }); onChanged(); return; }
    catch (e) { setProblem(e instanceof Error && /No connection/i.test(e.message) ? 'This needs signal. Try again when you have some.' : e instanceof Error ? e.message : 'Something went wrong. Try again.'); }
    setBusy(false);
  };
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flex: 1 }}><Body strong>{fmtDateTime(r.created_at)}</Body></View>
        <Pill tone={stageTone(r) as Tone}>{stageWords(r)}</Pill>
      </View>
      {r.lines.map(l => (
        <View key={l.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <View style={{ flex: 1 }}><Body>{requestLineWords(l)}</Body></View>
          {r.status === 'approved' && !!l.state && <Pill tone={lineStateTone(l) as Tone}>{lineStateWords(l)}</Pill>}
        </View>
      ))}
      <Body tone="muted">{askedWords(r)}</Body>
      {r.status === 'exception' && <Body tone="muted">This is outside the item’s rules, so your manager decides.</Body>}
      {(r.status === 'approved' || r.status === 'declined') && !!r.decision_note && <Body tone="muted">{`${r.decided_by_name || 'They'} said: ${r.decision_note}`}</Body>}
      <Problem>{problem}</Problem>
      {mayCancel(r) && (sure
        ? <View style={{ gap: 8 }}>
            <Notice tone="warn">It is cancelled and nobody will act on it. You can ask again at any time.</Notice>
            <Button kind="danger" icon="close-circle-outline" onPress={() => { void cancel(); }} busy={busy}>Take it back</Button>
            <Button kind="plain" onPress={() => setSure(false)} disabled={busy}>Keep it</Button>
          </View>
        : <Button kind="plain" icon="arrow-undo-outline" onPress={() => setSure(true)}>Take it back</Button>)}
    </Card>
  );
}

// Ask for uniform: why, and what, then the office gives it out or orders it. Outside an item's rules the Worker says so (409) and the person says why, for their manager to decide.
function Ask({ onClose, onSent }: { onClose: () => void; onSent: (said: string) => void }) {
  const { api } = useSession();
  const shop = useRead<Shop>(UNIFORM_PATHS.shop);
  const [reason, setReason] = useState('');
  const [lines, setLines] = useState<TakeLine[]>(() => [newLine()]);
  const [note, setNote] = useState('');
  const [why, setWhy] = useState('');
  const [outside, setOutside] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const sent = useRef<{ key: string; ref: string } | null>(null);
  const options = askOptions(shop.data);
  const byVariant = new Map(options.map(o => [o.variant_id, o]));
  const refFor = () => { const key = JSON.stringify([reason, lines.map(l => [l.variant_id, l.qty]), note, why]); if (sent.current?.key !== key) sent.current = { key, ref: makeRef() }; return sent.current.ref; };
  const set = (key: string, patch: Partial<TakeLine>) => setLines(ls => ls.map(l => (l.key === key ? { ...l, ...patch } : l)));
  const choices: Option<AskOption>[] = options.map(o => ({ key: o.variant_id, title: o.label, item: o }));
  const search = (q: string) => { const w = q.trim().toLowerCase(); return choices.filter(c => c.title.toLowerCase().includes(w)); };
  const send = async () => {
    if (outside && !why.trim()) return setProblem('Say why you need it. Your manager will read it.');
    const made = askBody(reason, lines, note, outside ? why : '', refFor());
    if ('error' in made) return setProblem(made.error);
    setProblem(''); setBusy(true);
    try {
      const r = await api<{ status?: string }>(UNIFORM_PATHS.requests, { method: 'POST', body: made.body });
      sent.current = null;
      onSent(r?.status === 'exception' ? 'Sent to your manager to decide.' : 'Sent to the office.'); onClose();
      return;
    } catch (e) {
      const message = e instanceof Error ? e.message : '';
      if (outsideRules(message)) setOutside(true);
      setProblem(/No connection/i.test(message) ? 'Asking for uniform needs signal. Try again when you have some.' : message || 'Something went wrong. Try again.');
    }
    setBusy(false);
  };
  return (
    <Screen>
      <Title>Ask for uniform</Title>
      <Body tone="muted">Choose what you need and why. The office gives it out, or orders it for you if it isn’t on the shelf.</Body>
      {!shop.data ? (shop.error ? <Problem>{shop.error}</Problem> : <Body tone="muted">Loading…</Body>)
        : options.length === 0 ? <Empty icon="shirt-outline">No uniform is offered to your kind of employee yet. Ask the office.</Empty>
        : (
          <>
            <Heading>Why do you need it?</Heading>
            <Choice<string> options={(REQUEST_REASONS as string[][]).map(r => ({ key: r[0], label: r[1] }))} value={reason} onChange={setReason} disabled={busy} />
            <Heading>What do you need?</Heading>
            {lines.map((l, i) => {
              const o = byVariant.get(l.variant_id);
              return (
                <Card key={l.key}>
                  <ChooseField<AskOption> label={i === 0 ? 'Item' : `Item ${i + 1}`} placeholder="Choose an item" value={o ? o.label : ''} options={choices} search={search} onChoose={c => set(l.key, { variant_id: c.variant_id })} />
                  <Field label="How many" value={l.qty} onChangeText={v => set(l.key, { qty: v.replace(/[^0-9]/g, '').slice(0, 2) })} keyboardType="number-pad" maxLength={2} />
                  {lines.length > 1 && <Button kind="plain" icon="close" onPress={() => setLines(ls => ls.filter(x => x.key !== l.key))}>Take this off</Button>}
                </Card>
              );
            })}
            {lines.length < MAX_REQUEST_LINES && <Button kind="plain" icon="add" onPress={() => setLines(ls => [...ls, newLine()])}>Add another item</Button>}
            <Body tone="muted">{`Anything marked “to be ordered” isn’t on the shelf now: it is ordered for you once it is approved. Up to ${MAX_REQUEST_QTY} of one item at a time.`}</Body>
            {outside && <Notice tone="warn">This is outside the item’s rules. You can still ask: say why, and your manager will decide.</Notice>}
            {outside && <Field label="Why do you need it anyway?" value={why} onChangeText={setWhy} maxLength={300} />}
            <Field label="Note (optional)" value={note} onChangeText={setNote} maxLength={300} />
            <Problem>{problem}</Problem>
            <Button icon="paper-plane-outline" onPress={() => { void send(); }} busy={busy}>Ask for it</Button>
          </>
        )}
      <Button kind="plain" onPress={onClose} disabled={busy}>Cancel</Button>
    </Screen>
  );
}
