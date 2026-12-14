// Calendar (More > My work): holidays, RDOs, leave, jobs on, people milestones, due items and events, in a month, a week, a day or an agenda. GET /calendar?from&to&layers=.
// Which items sit on which day, the layers, the stepping and every word are the web app's own rules (shared/calendar-core.js); the server says which layers this person has.
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { DOWS, LAYERS, VIEWS, agendaEmpty, agendaGroups, calendarRange, calendarTitle, dayClearNote, daySections, expandByDay, holidayHeadline, isDayMark, itemColour, itemMeta, itemTags, layersShown, monthCell,
  monthWeeks, onToday, relDay, scopeNote, SECTION_TITLES, stepDate, summarise, toggleLayer, visibleItems, weekHead } from '@shared/calendar-core.js';
import { useRead } from '@/lib/use-read';
import { useSession } from '@/lib/session';
import { EventForm, type EventCopy } from '@/calendar-event';
import { fmtDate, fmtTime, localToday, parseDay } from '@/lib/dates';
import { useTheme } from '@/theme';
import { Body, Button, Card, Choice, Heading, Loading, Notice, Pill, Problem, Screen, Title, Toggle } from '@/ui';

type Item = { id: string; kind: string; layer: string; date: string; end_date: string | null; title: string; subtitle?: string | null; tint?: string | null; colour?: string | null; people?: { id: string; name: string }[]; editable?: boolean; event?: EventCopy; time?: string | null; end_time?: string | null; hours?: number | null; status?: string | null; draft?: boolean; masked?: boolean };
type Cal = { from: string; to: string; today: string; scope: Record<string, string | boolean | number[] | null>; items: Item[] };
type Colour = { hex: string } | { tint: string };

const FMT = {
  short: (d: string) => parseDay(d).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }),
  long: (d: string) => parseDay(d).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' }),
  monthYear: (d: string) => parseDay(d).toLocaleDateString('en-AU', { month: 'long', year: 'numeric' }),
  date: (d: string) => fmtDate(d),
  range: (a: string, b: string) => `${fmtDate(a)} – ${fmtDate(b)}`,
};
const ALL = LAYERS.map((l: { key: string }) => l.key).join(',');


export default function CalendarScreen() {
  const t = useTheme();
  const today = localToday();
  const [view, setView] = useState<string>('month');
  const [date, setDate] = useState(today);
  const [picked, setPicked] = useState(today);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const { changed } = useSession();
  const [editing, setEditing] = useState<{ event: EventCopy | null; date: string } | null>(null);
  const [said, setSaid] = useState('');
  const range = calendarRange(view, date) as { from: string; to: string; monthStart?: string; days?: string[] };
  const read = useRead<Cal>(`/calendar?from=${range.from}&to=${range.to}&layers=${ALL}`);
  const data = read.data && read.readPath?.startsWith(`/calendar?from=${range.from}&to=${range.to}`) ? read.data : undefined;
  const items = useMemo(() => (data ? (visibleItems(data.items, hidden) as Item[]) : []), [data, hidden]);
  const byDay = useMemo(() => expandByDay(items, range.from, range.to) as Map<string, Item[]>, [items, range.from, range.to]);
  const mine = data ? (layersShown(data.scope) as { key: string; label: string }[]) : [];
  const colourOf = (it: Item) => {
    const c = itemColour(it) as Colour;
    if ('hex' in c) return c.hex;
    const k = `tint${c.tint.charAt(0).toUpperCase()}${c.tint.slice(1)}` as keyof typeof t;
    return (t[k] as string) || t.muted;
  };
  const step = (n: number) => { const d = stepDate(view, date, n) as string; setDate(d); setPicked(d); };
  const pick = (d: string) => { setPicked(d); if (view === 'month') setDate(d); };

  const itemRow = (it: Item, last: boolean) => (
    <View key={`${it.id}-${it.date}`} style={{ flexDirection: 'row', gap: 10, paddingVertical: 8, borderBottomWidth: last ? 0 : 1, borderBottomColor: t.line }}>
      <View style={{ width: 6, borderRadius: 3, backgroundColor: colourOf(it) }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Body strong>{it.title}</Body>
        <Body tone="muted">{itemMeta(it, FMT) as string || (SECTION_TITLES as Record<string, string>)[it.layer]}</Body>
        {(it.people?.length || 0) > 0 && it.kind !== 'leave' && <Body tone="muted">{it.people!.slice(0, 6).map(p => p.name).join(', ')}{it.people!.length > 6 ? ` and ${it.people!.length - 6} more` : ''}</Body>}
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>{(itemTags(it) as string[]).map(x => <Pill key={x} tone="warn">{x}</Pill>)}</View>
        {it.editable && it.event && <View style={{ alignSelf: 'flex-start' }}><Button kind="plain" icon="create-outline" onPress={() => { setSaid(''); setEditing({ event: it.event!, date: it.date }); }}>Change</Button></View>}
      </View>
    </View>
  );

  const dayBlock = (iso: string, showTitle: boolean) => {
    const list = byDay.get(iso) || [];
    const head = weekHead(byDay, iso) as { holiday?: Item; rdo?: Item };
    const marks = list.filter(isDayMark), rest = list.filter((x: Item) => !isDayMark(x));
    const sections = daySections(rest) as { layer: { key: string }; rows: Item[] }[];
    return (
      <Card key={iso}>
        {showTitle && <Heading>{`${relDay(iso, today) ? `${relDay(iso, today)} · ` : ''}${FMT.long(iso)}`}</Heading>}
        {(head.holiday || head.rdo) && <Notice tone="info">{holidayHeadline(head.holiday, head.rdo) as string}</Notice>}
        {sections.length === 0 ? <Body tone="muted">{dayClearNote(head.holiday, head.rdo) as string}</Body> : sections.map(s => (
          <View key={s.layer.key} style={{ gap: 2 }}>
            <Body strong>{(SECTION_TITLES as Record<string, string>)[s.layer.key]}</Body>
            {s.rows.map((it, i) => itemRow(it, i === s.rows.length - 1))}
          </View>
        ))}
        {marks.length > 0 && rest.length > 0 && null}
        {data?.scope.can_create_events === true && <Button kind="plain" icon="add" onPress={() => { setSaid(''); setEditing({ event: null, date: iso }); }}>Add an event</Button>}
      </Card>
    );
  };

  return (
    <Screen>
      <Title>Calendar</Title>
      <Choice options={(VIEWS as string[][]).map(([k, label]) => ({ key: k, label }))} value={view} onChange={v => { setView(v); }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}><Button kind="plain" icon="chevron-back" onPress={() => step(-1)}>Previous</Button></View>
        <View style={{ flex: 1 }}><Button kind="plain" disabled={onToday(view, date, range, today) as boolean} onPress={() => { setDate(today); setPicked(today); }}>Today</Button></View>
        <View style={{ flex: 1 }}><Button kind="plain" icon="chevron-forward" onPress={() => step(1)}>Next</Button></View>
      </View>
      <Heading>{calendarTitle(view, date, range, today, FMT) as string}</Heading>
      {read.offlineAt !== null && <Notice tone="warn" icon="cloud-offline-outline">{`No signal. Showing what was saved at ${fmtTime(read.offlineAt)}.`}</Notice>}
      <Problem>{read.error}</Problem>
      {!!said && <Notice tone="ok">{said}</Notice>}
      {editing && data && <EventForm key={editing.event?.id || 'new'} event={editing.event} date={editing.date} today={today} scope={data.scope} onClose={() => setEditing(null)}
        onDone={words => { setEditing(null); setSaid(words); changed(); void read.reload(); }} />}
      {!data ? (read.error ? null : <Loading />) : (
        <>
          {view === 'month' && range.monthStart && (
            <Card>
              <View style={{ flexDirection: 'row' }}>{DOWS.map((d: string) => <View key={d} style={{ flex: 1, alignItems: 'center' }}><Body tone="muted">{d.slice(0, 1)}</Body></View>)}</View>
              {(monthWeeks(range.monthStart) as (string | null)[][]).map((row, ri) => (
                <View key={ri} style={{ flexDirection: 'row' }}>
                  {row.map((iso, ci) => {
                    if (!iso) return <View key={ci} style={{ flex: 1, height: 52 }} />;
                    const cell = monthCell(byDay, iso, true) as { holiday: boolean; rdo: boolean; list: Item[] };
                    const seen = new Set<string>(), dots: string[] = [];
                    for (const x of cell.list) { const c = colourOf(x); if (!seen.has(c) && dots.length < 4) { seen.add(c); dots.push(c); } }
                    const on = iso === picked, isToday = iso === today;
                    return (
                      <Pressable key={ci} accessibilityRole="button" accessibilityLabel={`${FMT.long(iso)}${cell.list.length ? `, ${cell.list.length} on` : ''}`} onPress={() => pick(iso)}
                        style={{ flex: 1, height: 52, alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 10, backgroundColor: on ? t.accent : cell.holiday ? t.surface2 : 'transparent', borderWidth: isToday && !on ? 1 : 0, borderColor: t.accent2 }}>
                        <Body strong={on || isToday}>{Number(iso.slice(8))}</Body>
                        <View style={{ flexDirection: 'row', gap: 3, height: 6 }}>{dots.map(c => <View key={c} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c }} />)}</View>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </Card>
          )}
          {view === 'month' && dayBlock(picked.slice(0, 7) === range.monthStart!.slice(0, 7) ? picked : range.monthStart!, true)}
          {view === 'week' && (range.days || []).map(d => dayBlock(d, true))}
          {view === 'day' && dayBlock(date, false)}
          {view === 'agenda' && (() => {
            const groups = agendaGroups(items, range.from, range.to) as [string, Item[]][];
            return groups.length === 0 ? <Body tone="muted">{agendaEmpty(range.from, range.to, FMT) as string}</Body> : groups.map(([d, list]) => (
              <Card key={d}>
                <Heading>{`${relDay(d, today) ? `${relDay(d, today)} · ` : ''}${FMT.long(d)}`}</Heading>
                {list.map((it, i) => itemRow(it, i === list.length - 1))}
              </Card>
            ));
          })()}
          {items.length > 0 && view !== 'agenda' && <Body tone="muted">{summarise(items) as string}</Body>}
          {mine.length > 0 && (
            <Card>
              <Heading>Show</Heading>
              {mine.map(l => (
                <View key={l.key} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 }}>
                  <Body>{l.label}</Body>
                  <Toggle value={!hidden.has(l.key)} onValueChange={() => setHidden(h => toggleLayer(h, l.key) as Set<string>)} accessibilityLabel={`Show ${l.label}`} />
                </View>
              ))}
              {!!(scopeNote(data.scope) as string) && <Body tone="muted">{scopeNote(data.scope) as string}</Body>}
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}
