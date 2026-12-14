// Allowances waiting for the person's decision (Approvals > Allowances), for a level with Can approve on Allowances: weeks that are over, for the people the level may decide.
// GET /allowances/pending lists them (the Worker leaves out anyone outside the level's scope); POST /allowances/decide approves or rejects, one week or all of them. A reject asks for one
// reason, sent to the person. Every word comes from the web app's own rules (shared/field-core.js); the Worker checks every decision again (a week not over, no rate set, already paid).
// The shared approvals kinds are leave, time and expenses, so this one is added here, as the web's Home does.
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, View } from 'react-native';
import { allowanceRow } from '@shared/field-core.js';
import { useSession } from '@/lib/session';
import { useRead } from '@/lib/use-read';
import { fmtDate, fmtTime, parseDay } from '@/lib/dates';
import { fmtMoney } from '@/lib/money';
import { useTheme } from '@/theme';
import { Body, Button, Card, Empty, Field, Notice, Pill, Problem } from '@/ui';
import { column } from '@/lib/layout';

export const ALLOWANCES_PENDING = '/allowances/pending';
const DECIDE = '/allowances/decide';
// The same shape as the other kinds, so Home and the tabs treat it alike.
export const ALLOWANCE_KIND = { key: 'allowances', label: 'Allowances', one: 'allowance', many: 'allowances', sub: 'Allowances your team has earned, week by week. A week can be decided once it is over.', empty: 'No allowances are waiting for your decision.' };

type Pending = { employee_id: string; employee_name: string; allowance_id: string; week_start: string } & Record<string, unknown>;
type Shown = { key: string; week: string; name: string; what: string; jobs: string; was: string; amount: string | null; note: string; notOver: string; state: { label: string } };
const fmt = {
  fmtRange: (a: string, b: string) => `${fmtDate(a)} – ${fmtDate(b)}`,
  fmtHours: (n: number) => `${Number(n || 0).toFixed(1).replace(/\.0$/, '')}h`,
  fmtMoney,
  shortDay: (d: string) => parseDay(d).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }),
};
const item = (r: Pending) => ({ employee_id: r.employee_id, allowance_id: r.allowance_id, week_start: r.week_start });

export function AllowanceQueue() {
  const { api, changed } = useSession();
  const t = useTheme();
  const list = useRead<{ rows: Pending[] }>(ALLOWANCES_PENDING);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState('');
  const [problem, setProblem] = useState('');
  const [rejecting, setRejecting] = useState<Pending[] | null>(null);
  const [reason, setReason] = useState('');
  const rows = list.data?.rows;

  const decide = async (some: Pending[], action: 'approve' | 'reject', note = '') => {
    setBusy(true); setProblem(''); setSaid('');
    try {
      const res = await api<{ done: number; failed?: { error: string }[] }>(DECIDE, { method: 'POST', body: { items: some.map(item), action, note } });
      const bad = res.failed?.length || 0;
      setSaid(`${action === 'approve' ? 'Approved' : 'Declined'} ${res.done}${bad ? `, ${bad} not done` : ''}`);
      if (bad) setProblem(`${bad === 1 ? '1 allowance' : `${bad} allowances`} not done: ${res.failed![0].error}`);
      await list.reload(); changed();
    } catch (e) { setProblem(e instanceof Error ? e.message : 'Something went wrong. Try again.'); }
    setBusy(false);
  };
  const approveAll = () => Alert.alert(`Approve all ${rows!.length}?`, 'Each is decided separately, and any the Worker will not take (a week with no rate set) is left here.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Approve all', onPress: () => { void decide(rows!, 'approve'); } }]);

  return (
    <>
      <Body tone="muted">{ALLOWANCE_KIND.sub}</Body>
      {list.offlineAt !== null && <Notice tone="warn" icon="cloud-offline-outline">{`No signal. Showing what was saved at ${fmtTime(list.offlineAt)}. A decision needs signal.`}</Notice>}
      <Problem>{list.error}</Problem>
      {!!said && <Notice tone="ok">{said}</Notice>}
      <Problem>{problem}</Problem>
      {!rows ? (list.error ? null : <Body tone="muted">Loading…</Body>)
        : rows.length === 0 ? <Empty icon="checkmark-done-outline">{ALLOWANCE_KIND.empty}</Empty>
        : (
          <>
            {rows.length > 1 && <Button icon="checkmark-done" onPress={approveAll} busy={busy}>{`Approve all ${rows.length}`}</Button>}
            {rows.map(r => {
              const s = allowanceRow(r, fmt) as Shown;
              return (
                <Card key={s.key}>
                  <Body strong>{`${r.employee_name} · ${s.name}`}</Body>
                  <Body tone="muted">{s.week}</Body>
                  <Body>{s.what}</Body>
                  {!!s.jobs && <Body tone="muted">{s.jobs}</Body>}
                  {!!s.was && <Body tone="muted">{s.was}</Body>}
                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                    {s.amount ? <Pill tone="ok">{s.amount}</Pill> : <Pill tone="danger">No rate</Pill>}
                    {s.state.label ? <Pill tone="warn">{s.state.label}</Pill> : null}
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}><Button icon="checkmark" onPress={() => { void decide([r], 'approve'); }} busy={busy} disabled={busy}>Approve</Button></View>
                    <View style={{ flex: 1 }}><Button kind="plain" icon="close" onPress={() => { setReason(''); setRejecting([r]); }} disabled={busy}>Decline</Button></View>
                  </View>
                </Card>
              );
            })}
          </>
        )}
      <Modal visible={!!rejecting} transparent animationType="slide" onRequestClose={() => setRejecting(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' }}>
          <View style={{ ...column, backgroundColor: t.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 22, gap: 14 }}>
            <Body strong>Decline this allowance?</Body>
            <Field label="Reason (sent to them)" value={reason} onChangeText={setReason} multiline autoFocus />
            <Button kind="danger" onPress={() => { const some = rejecting; setRejecting(null); if (some) void decide(some, 'reject', reason.trim()); }}>Decline</Button>
            <Button kind="plain" onPress={() => setRejecting(null)}>Cancel</Button>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}
