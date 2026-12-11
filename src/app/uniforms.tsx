// My uniforms: what the person has been given, what is still to be confirmed, everything they have been given, and Take from the stockroom for the things the office has marked
// for staff to take themselves. What a line is called and which items can be taken are the web Field view's own rules (shared/uniform-core.js); what is read and sent is in
// src/lib/uniforms-core.ts. A take needs signal (the shelf has to be live), and whether it is inside the item's rules is the Worker's to say: its words are shown as they come.
// Asking for uniform, the person's requests and confirming receipt are not in AccurateHR's mobile contract yet, so this screen says they are on the website.
import { useRef, useState } from 'react';
import { Image, Linking, View } from 'react-native';
import { Redirect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { can } from '@shared/access.js';
import { API_URL } from '@/lib/config';
import { fmtDateTime, fmtTime } from '@/lib/dates';
import { useSession } from '@/lib/session';
import { useRead } from '@/lib/use-read';
import { ASK_ON_WEBSITE, issueFrom, issueWords, lineWords, makeRef, MAX_REQUEST_LINES, MAX_REQUEST_QTY, newLine, pictureUri, saysAsk, takeBody, takeOptions, UNIFORM_PATHS, waiting, type OnPerson, type Shop, type TakeLine, type TakeOption } from '@/lib/uniforms-core';
import { ChooseField, type Option } from '@/pickers';
import { useTheme } from '@/theme';
import { Body, Button, Card, Empty, Field, Heading, Notice, Pill, Problem, Screen, Title } from '@/ui';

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
  const [taking, setTaking] = useState(false);
  const [said, setSaid] = useState('');
  if (state.status !== 'signedIn') return <Redirect href="/" />;
  if (!allowed) return <Screen><Title>My uniforms</Title><Empty icon="lock-closed-outline">Your access level does not include uniforms.</Empty></Screen>;
  if (taking) return <Take onClose={() => setTaking(false)} onTaken={() => { setSaid('Taken: it is on your list.'); void person.reload(); }} />;
  const data = person.data, unconfirmed = waiting(data?.issues);
  return (
    <Screen>
      <Title>My uniforms</Title>
      {person.offlineAt !== null && <Notice tone="warn" icon="cloud-offline-outline">{`No signal. Showing what was saved at ${fmtTime(person.offlineAt)}.`}</Notice>}
      {!!said && <Notice tone="ok">{said}</Notice>}
      <Problem>{person.error}</Problem>
      <Button icon="shirt-outline" onPress={() => { setSaid(''); setTaking(true); }}>Take from the stockroom</Button>
      {!data ? (person.error ? null : <Body tone="muted">Loading…</Body>) : (
        <>
          {unconfirmed.length > 0 && (
            <>
              <Heading>Confirm you received these</Heading>
              <Card>
                {unconfirmed.map(i => <View key={i.id} style={{ gap: 2 }}><Body strong>{fmtDateTime(i.created_at)}</Body><Body tone="muted">{issueWords(i)}</Body></View>)}
                <Notice tone="warn">Confirming that you received them is done on the AccurateHR website for now.</Notice>
                <Button kind="plain" icon="globe-outline" onPress={() => { void Linking.openURL(API_URL); }}>Open the website</Button>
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
          <Body tone="muted">Asking for uniform, following your requests and confirming what you received are done on the AccurateHR website for now.</Body>
        </>
      )}
    </Screen>
  );
}

// Take from the stockroom: only what can be taken, with how many are free on the shelf. Needs signal; the Worker counts a send repeated after a dropped answer once (client_ref).
function Take({ onClose, onTaken }: { onClose: () => void; onTaken: () => void }) {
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
            {ask && <Notice tone="warn">{ASK_ON_WEBSITE}</Notice>}
            <Button icon="checkmark" onPress={() => { void send(); }} busy={busy}>Take it</Button>
          </>
        )}
      <Button kind="plain" onPress={onClose} disabled={busy}>Cancel</Button>
    </Screen>
  );
}
