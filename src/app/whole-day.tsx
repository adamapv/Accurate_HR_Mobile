// Everyone today: where everyone is working, read only. Each published job for a day and who is on it, a day at a time (a week back to two weeks ahead), with a search for a
// person or a job. What the Worker sends is the web Field view's own answer (GET /schedule/day) and the search and the day steps are its rules (shared/field-core.js). Only a level
// with the Whole-day schedule area is offered it, and the Worker says no to anyone else.
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { can } from '@shared/access.js';
import { crewName, dayLongOf, schedRowTitle, wholeDayRows, wholeDayStep, WHOLE_DAY_WORDS } from '@shared/field-core.js';
import { useSession } from '@/lib/session';
import { useRead } from '@/lib/use-read';
import { fmtTime, localToday, parseDay } from '@/lib/dates';
import { useTheme } from '@/theme';
import { Body, Button, Card, Empty, Field, Notice, Problem, Screen, Title, Touch } from '@/ui';

type Crew = { id: string; name: string; aka: string | null; me?: boolean };
type Row = { company_id: string | number; job_id: string | number; activity?: boolean; name: string; customer_name: string | null; site_name: string | null; crew: Crew[]; plant: string[]; found: string[]; mine: boolean };
type Day = { date: string; published: boolean; rows: Row[]; people: number };
const longDate = (iso: string) => parseDay(iso).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default function WholeDay() {
  const { state } = useSession();
  const t = useTheme();
  const today = localToday();
  const [day, setDay] = useState(today);
  const [q, setQ] = useState('');
  const allowed = state.status === 'signedIn' && can(state.me.access, 'schedule_day');
  const feed = useRead<Day>(allowed ? `/schedule/day?date=${day}` : null);
  if (state.status !== 'signedIn') return <Redirect href="/" />;
  if (!allowed) return <Screen><Title>{WHOLE_DAY_WORDS.title as string}</Title><Empty icon="lock-closed-outline">Your access level does not include the whole-day schedule.</Empty></Screen>;
  const data = feed.data?.date === day ? feed.data : null;
  const rows = wholeDayRows(data?.rows || [], q) as Row[];
  const prev = wholeDayStep(day, today, -1) as string | null, next = wholeDayStep(day, today, 1) as string | null;
  const step = (to: string | null, label: string, icon: 'chevron-back' | 'chevron-forward') => (
    <Touch accessibilityRole="button" accessibilityLabel={label} disabled={!to} onPress={() => to && setDay(to)} style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface2, opacity: to ? 1 : 0.4 }}>
      <Ionicons name={icon} size={22} color={t.fg} />
    </Touch>
  );
  return (
    <Screen>
      <Title>{WHOLE_DAY_WORDS.title as string}</Title>
      <Body tone="muted">{WHOLE_DAY_WORDS.sub as string}</Body>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {step(prev, 'The day before', 'chevron-back')}
        <Text accessibilityRole="header" style={{ flex: 1, textAlign: 'center', color: t.fg, fontSize: 18, fontWeight: '800' }}>{dayLongOf(day, today, longDate) as string}</Text>
        {step(next, 'The day after', 'chevron-forward')}
      </View>
      {day !== today && <Button kind="plain" icon="today-outline" onPress={() => setDay(today)}>Today</Button>}
      <Field label={WHOLE_DAY_WORDS.search as string} value={q} onChangeText={setQ} autoCorrect={false} autoCapitalize="none" returnKeyType="search" />
      {feed.offlineAt !== null && <Notice tone="warn" icon="cloud-offline-outline">{`No signal. Showing what was saved at ${fmtTime(feed.offlineAt)}.`}</Notice>}
      <Problem>{feed.error}</Problem>
      {!data ? (feed.error ? null : <Body tone="muted">Loading…</Body>)
        : !data.published ? <Empty icon="calendar-outline">{WHOLE_DAY_WORDS.empty as string}</Empty>
        : rows.length === 0 ? <Empty icon="search-outline">{q.trim() ? `No one and no job matches “${q.trim()}”.` : (WHOLE_DAY_WORDS.empty as string)}</Empty>
        : (
          <>
            <Body tone="muted">{q.trim() ? `${plural(rows.length, 'job')} match` : `${plural(data.rows.length, 'job')} · ${plural(data.people, 'person', 'people')} working`}</Body>
            {rows.map(r => (
              <Card key={`${r.company_id}:${r.job_id}`}>
                <Body strong>{[(schedRowTitle({ ...r, job_name: r.name }) as { tag: string; name: string }).tag, r.name].join(' ')}{r.mine ? ' · you' : ''}</Body>
                {!!(r.customer_name || r.site_name) && <Body tone="muted">{[r.customer_name, r.site_name].filter(Boolean).join(' · ')}</Body>}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {r.crew.map(c => (
                    <View key={c.id} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: c.me ? t.accent : r.found.includes(c.id) ? t.warn : t.surface2 }}>
                      <Text style={{ color: c.me || r.found.includes(c.id) ? '#FFFFFF' : t.fg, fontSize: 15, fontWeight: c.me || r.found.includes(c.id) ? '800' : '600' }}>{crewName(c) as string}</Text>
                    </View>
                  ))}
                </View>
                {r.plant.length > 0 && <Body tone="muted">{`Plant: ${r.plant.join(', ')}`}</Body>}
              </Card>
            ))}
          </>
        )}
    </Screen>
  );
}
