// Company news on Home: what the office has posted for everyone, with the unread ones marked, Read more, and "I’ve read and understood" for a notice that has to be
// acknowledged. As on the web Field view, what was new when Home opened stays for this visit (so a card does not vanish the moment Read more marks it read), at most three,
// with the earlier ones a tap away. Marking one read or acknowledged needs signal: the Worker keeps who read what. Rich text is drawn natively (src/rich.tsx); pictures inside a notice are
// not drawn yet (their route is not in the mobile contract).
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { fmtDate } from '@/lib/dates';
import { useRead } from '@/lib/use-read';
import { useSession } from '@/lib/session';
import { RichText } from '@/rich';
import { Body, Button, Card, Heading, Notice, Pill, Problem } from '@/ui';

export type Announcement = { id: string; title: string; body: string; body_html: string | null; priority: string; pinned: number | boolean; requires_ack: number | boolean; created_at: string; author_name: string | null; read: number | boolean; acknowledged: number | boolean };
type Feed = { rows: Announcement[]; unread: number };
const isLong = (a: Announcement) => (a.body || '').length > 220 || (a.body || '').split('\n').length > 3;

export function CompanyNews() {
  const { api, changed } = useSession();
  const ann = useRead<Feed>('/announcements');
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const [said, setSaid] = useState('');
  const seen = useRef(new Set<string>());
  const rows = ann.data?.rows || [];
  rows.filter(a => !a.read || (a.requires_ack && !a.acknowledged)).forEach(a => seen.current.add(a.id));
  if (!rows.length) return null;
  const shown = all ? rows : rows.filter(a => seen.current.has(a.id)).slice(0, 3);
  const mark = async (a: Announcement, acknowledge: boolean) => {
    setBusy(a.id); setProblem(''); setSaid('');
    try {
      await api('/announcements/read', { method: 'POST', body: { id: a.id, acknowledge } });
      if (acknowledge) setSaid('Thanks, it’s recorded.');
      await ann.reload(); changed();
    } catch (e) { setProblem(e instanceof Error && /No connection/i.test(e.message) ? 'This needs signal. Try again when you have some.' : e instanceof Error ? e.message : 'Something went wrong. Try again.'); }
    setBusy('');
  };
  return (
    <>
      <Heading right={ann.data && ann.data.unread > 0 ? <Pill tone="warn">{`${ann.data.unread} new`}</Pill> : undefined}>Company news</Heading>
      {!!said && <Notice tone="ok">{said}</Notice>}
      <Problem>{problem}</Problem>
      {shown.map(a => {
        const unread = !a.read || !!(a.requires_ack && !a.acknowledged);
        const long = isLong(a) || !!a.body_html;
        const expanded = !!open[a.id];
        return (
          <Card key={a.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {unread && <Pill tone="warn">New</Pill>}
              {a.priority === 'important' && <Pill tone="danger">Important</Pill>}
              {!!a.pinned && <Pill tone="neutral">Pinned</Pill>}
            </View>
            <Body strong>{a.title}</Body>
            <Body tone="muted">{[a.author_name, fmtDate(a.created_at)].filter(Boolean).join(' · ')}</Body>
            {expanded && a.body_html ? <RichText value={a.body_html} pictures /> : !!a.body && <Body numberOfLines={expanded ? undefined : 3}>{a.body}</Body>}
            {!!a.requires_ack && (a.acknowledged ? <Pill tone="ok">Acknowledged</Pill>
              : <Button icon="checkmark-circle-outline" onPress={() => { void mark(a, true); }} busy={busy === a.id}>I’ve read and understood</Button>)}
            {long && <Button kind="plain" onPress={() => { setOpen(o => ({ ...o, [a.id]: !expanded })); if (!expanded && !a.read && !a.requires_ack) void mark(a, false); }}>{expanded ? 'Show less' : 'Read more'}</Button>}
            {!long && !a.read && !a.requires_ack && <Button kind="plain" onPress={() => { void mark(a, false); }} busy={busy === a.id}>Mark as read</Button>}
          </Card>
        );
      })}
      {(all || rows.length > shown.length) && <Button kind="plain" onPress={() => setAll(v => !v)}>{all ? 'Show fewer' : shown.length === 0 ? `Read earlier news (${rows.length})` : `Show all ${rows.length}`}</Button>}
    </>
  );
}
