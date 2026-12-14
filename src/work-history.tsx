// My week > History: the person's own hours by day for a range ending today (GET /work-history/mine). The ranges, the weeks, the totals and every word are the web app's own rules (shared/field-core.js).
import { useState } from 'react';
import { View } from 'react-native';
import { HISTORY_DEFAULT_RANGE, HISTORY_EMPTY, HISTORY_OTHER_SUB, HISTORY_RANGES, historyDayMins, historyDetail, historyEarliestText, historyFrom, historyHours, historyJobTag, historyKindPill, historySourcePill, historyTimes,
  historyTotals, historyWeeks, historyWeeksWith, historyWorkedMins } from '@shared/field-core.js';
import { useRead } from '@/lib/use-read';
import { fmtDate, fmtTime, localToday, parseDay } from '@/lib/dates';
import { Body, Card, Choice, Empty, Figures, Heading, Loading, Notice, Pill, Problem, type Figure, type Tone } from '@/ui';

type Block = { work_date: string; start_time: string | null; end_time: string | null; mins: number; source: string; kind: string; label: string; job_id: string | null; company_id: string | null; detail?: string | null };
type History = { from: string; to: string; earliest: string | null; blocks: Block[] };
type Week = { week: string; job: number; other: number; leave: number; days: [string, Block[]][] };

const tone = (t: string): Tone => (t === 'ok' || t === 'warn' || t === 'danger' || t === 'info' ? t : 'neutral');
const dayName = (iso: string) => parseDay(iso).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'short' });

export function WorkHistory() {
  const today = localToday();
  const [range, setRange] = useState<string>(HISTORY_DEFAULT_RANGE);
  const read = useRead<History>(`/work-history/mine?from=${historyFrom(range, today)}&to=${today}`);
  const data = read.data;
  const weeks = (data ? historyWeeks(data.blocks) : []) as Week[];
  const totals = historyTotals(weeks) as { job: number; other: number; leave: number };
  const figures: Figure[] = [
    { key: 'worked', label: 'Hours worked', value: historyHours(historyWorkedMins(totals)), sub: (historyWeeksWith(weeks.length) as string) },
    { key: 'job', label: 'On jobs', value: historyHours(totals.job) },
    { key: 'other', label: 'Other', value: historyHours(totals.other), sub: HISTORY_OTHER_SUB },
    ...(totals.leave ? [{ key: 'leave', label: 'Leave', value: historyHours(totals.leave) }] : []),
  ];
  return (
    <>
      <Choice options={HISTORY_RANGES.map((r: { value: string; label: string }) => ({ key: r.value, label: r.label }))} value={range} onChange={setRange} />
      {read.offlineAt !== null && <Notice tone="warn" icon="cloud-offline-outline">{`No signal. Showing what was saved at ${fmtTime(read.offlineAt)}.`}</Notice>}
      <Problem>{read.error}</Problem>
      {!data ? (read.error ? null : <Loading />) : weeks.length === 0 ? <Empty>{HISTORY_EMPTY}</Empty> : (
        <>
          <Figures figures={figures} />
          {!!data.earliest && <Body tone="muted">{historyEarliestText(fmtDate(data.earliest)) as string}</Body>}
          {weeks.map(w => (
            <Card key={w.week}>
              <Heading right={<Body strong>{historyHours(w.job + w.other)}</Body>}>{`Week of ${fmtDate(w.week)}`}</Heading>
              {w.days.map(([date, blocks]) => (
                <View key={date} style={{ gap: 4, paddingTop: 6 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Body strong>{dayName(date)}</Body>
                    <Body tone="muted">{historyHours(historyDayMins(blocks))}</Body>
                  </View>
                  {blocks.map((b, i) => {
                    const kind = historyKindPill(b) as [string, string] | null, src = historySourcePill(b) as { label: string; tone: string };
                    return (
                      <View key={i} style={{ gap: 4, paddingVertical: 4 }}>
                        <Body>{`${historyTimes(b)}  ${historyJobTag(b)}${b.label}${historyDetail(b)} · ${historyHours(b.mins)}`}</Body>
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          {kind && <Pill tone={tone(kind[1])}>{kind[0]}</Pill>}
                          <Pill tone={tone(src.tone)}>{src.label}</Pill>
                        </View>
                      </View>
                    );
                  })}
                </View>
              ))}
            </Card>
          ))}
        </>
      )}
    </>
  );
}
