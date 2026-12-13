// Home's card for someone partway through onboarding: how far they are, and the one thing to do next (the web Field view's own rules, shared/field-core.js). It reads the same
// answer as My onboarding, and shows nothing for anyone with no onboarding in progress.
import { router } from 'expo-router';
import { onbHero, onbMeta, onbPlan } from '@shared/field-core.js';
import { fmtDate, localToday } from '@/lib/dates';
import { useRead } from '@/lib/use-read';
import { Body, Button, Card, Heading, Pill, Row } from '@/ui';
import type { Onboarding, OnbItem } from '@/app/onboarding';

type Hero = { eyebrow: string; strong: string; rest: string; pct: number; tone: 'ok' | 'warn' | 'accent'; ring: string };

export function OnboardingCard({ first }: { first: string }) {
  const mine = useRead<Onboarding>('/onboarding/mine?full=1');
  const data = mine.data;
  if (!data?.run) return null;
  const hero = onbHero(data, first, (d: string) => fmtDate(String(d).slice(0, 10))) as Hero;
  const next = (onbPlan(data, data.today || localToday()) as { next: OnbItem | null }).next;
  return (
    <>
      <Heading>Your onboarding</Heading>
      <Card>
        <Pill tone={hero.tone === 'ok' ? 'ok' : hero.tone === 'warn' ? 'warn' : 'info'}>{hero.ring}</Pill>
        <Body><Body strong>{hero.strong}</Body>{hero.rest}</Body>
        {!!hero.eyebrow && <Body tone="muted">{hero.eyebrow}</Body>}
        {next && <Row icon="flag-outline" tint="teal" title={next.title} sub={`Up next · ${onbMeta(next, data.today || localToday(), (d: string) => fmtDate(String(d).slice(0, 10))) as string}`} onPress={() => router.push('/onboarding')} last />}
        <Button kind="plain" icon="flag-outline" onPress={() => router.push('/onboarding')}>Open my onboarding</Button>
      </Card>
    </>
  );
}
