// The fall gauge (More → Fall gauge): lay the phone's long edge along a pipe and read its fall as a plumber says it (1 in 60), against the fall wanted.
// It reads only which way is down, from the phone's own sensor, and nothing from the server; its rules are src/lib/fall-core.ts. It is shown to a level
// with Site tools. The sensor's package is loaded only here, when the gauge is opened, and never in safe mode. Nothing on it is animated: the figure is
// simply redrawn a few times a second, and less often with Calmer screen on.
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Redirect } from 'expo-router';
import { can } from '@shared/access.js';
import { SAFE_MODE } from '@/lib/crash';
import { FALL_WORDS, TARGETS, VERDICT_WORDS, fallFigure, fallWords, judge, ownTarget, smooth, tiltOf, zeroFrom, zeroIsSane, type Gravity } from '@/lib/fall-core';
import { useSession } from '@/lib/session';
import { useDisplay, useTheme } from '@/theme';
import { Dots, dotsCan } from '@/dots';
import { Body, Button, Card, Choice, Field, Notice, Pill, Problem, Screen, Title } from '@/ui';

// The phone's sensors are loaded only when the gauge is opened, and never in safe mode.
const sensors = () => require('expo-sensors') as typeof import('expo-sensors');

// This phone's own error, found by Zero. It belongs to the phone and not to a person, and is kept only while the app is open.
let ZERO = 0;

type TargetKey = (typeof TARGETS)[number]['key'] | 'own';

export default function FallGauge() {
  const { state } = useSession();
  const t = useTheme();
  const { calm } = useDisplay();
  const raw = useRef<number | null>(null);
  const [tilt, setTilt] = useState<number | null>(null);
  const [sensor, setSensor] = useState<'checking' | 'on' | 'none' | 'safe'>(SAFE_MODE ? 'safe' : 'checking');
  const [target, setTarget] = useState<TargetKey>('60');
  const [own, setOwn] = useState('');
  const [zero, setZero] = useState(ZERO);
  const [step, setStep] = useState<0 | 1 | 2>(0);   // Zero: not started, the first reading wanted, the second wanted
  const first = useRef(0);
  const [said, setSaid] = useState('');
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (SAFE_MODE) return;
    let live = true, sub: { remove: () => void } | null = null;
    void (async () => {
      try {
        const { Accelerometer } = sensors();
        if (!(await Accelerometer.isAvailableAsync())) { if (live) setSensor('none'); return; }
        if (!live) return;
        Accelerometer.setUpdateInterval(100);
        sub = Accelerometer.addListener((g: Gravity) => { const a = tiltOf(g); if (a !== null) raw.current = smooth(raw.current, a); });
        setSensor('on');
      } catch { if (live) setSensor('none'); }
    })();
    return () => { live = false; try { sub?.remove(); } catch { /* already gone */ } };
  }, []);
  useEffect(() => {
    const id = setInterval(() => setTilt(raw.current), calm ? 700 : 250);
    return () => clearInterval(id);
  }, [calm]);

  if (state.status !== 'signedIn' || !can(state.me.access, 'site_tools')) return <Redirect href="/" />;

  const wanted = target === 'own' ? ownTarget(own) : Number(target);
  const shown = tilt === null ? null : tilt - zero;
  const verdict = shown === null || wanted === null ? null : judge(shown, wanted);
  const figure = shown === null ? '' : fallFigure(shown);
  const colour = verdict === 'ok' ? t.ok : t.fg;

  const zeroNext = () => {
    setSaid(''); setProblem('');
    if (raw.current === null) return;
    if (step === 1) { first.current = raw.current; setStep(2); return; }
    const z = zeroFrom(first.current, raw.current);
    setStep(0);
    if (!zeroIsSane(z)) { setProblem(FALL_WORDS.zeroBad); return; }
    ZERO = z; setZero(z); setSaid(FALL_WORDS.zeroDone);
  };

  return (
    <Screen>
      <Title>{FALL_WORDS.title}</Title>
      {sensor === 'safe' && <Notice tone="warn">{FALL_WORDS.safe}</Notice>}
      {sensor === 'none' && <Notice tone="warn">{FALL_WORDS.none}</Notice>}
      {sensor === 'on' && (
        <Card>
          <View accessible accessibilityRole="text" accessibilityLabel={shown === null ? 'Reading' : `${fallWords(shown)}${verdict ? `. ${VERDICT_WORDS[verdict]}` : ''}`} style={{ alignItems: 'center', gap: 14, paddingVertical: 18 }}>
            {figure && dotsCan(figure) ? <Dots text={figure} size={64} color={colour} align="center" /> : <Body tone="muted">Reading…</Body>}
            {shown !== null && <Body tone="muted">{fallWords(shown)}</Body>}
            {verdict && <Pill tone={verdict === 'ok' ? 'ok' : 'warn'}>{VERDICT_WORDS[verdict]}</Pill>}
          </View>
        </Card>
      )}
      <Choice<TargetKey> options={[...TARGETS.map(x => ({ key: x.key as TargetKey, label: x.label })), { key: 'own', label: FALL_WORDS.own }]} value={target} onChange={setTarget} />
      {target === 'own' && <Field label={FALL_WORDS.ownLabel} value={own} onChangeText={setOwn} keyboardType="number-pad" maxLength={3} />}
      {target === 'own' && !!own && wanted === null && <Body tone="danger">{FALL_WORDS.ownBad}</Body>}
      <Body tone="muted">{FALL_WORDS.how}</Body>

      {sensor === 'on' && (
        <Card>
          {step === 0 ? (
            <>
              <Button kind="plain" icon="locate-outline" onPress={() => { setSaid(''); setProblem(''); setStep(1); }}>{FALL_WORDS.zero}</Button>
              {zero !== 0 && <Button kind="plain" onPress={() => { ZERO = 0; setZero(0); setSaid(''); }}>{FALL_WORDS.zeroClear}</Button>}
            </>
          ) : (
            <>
              <Body>{step === 1 ? FALL_WORDS.zeroOne : FALL_WORDS.zeroTwo}</Body>
              <Button icon="checkmark-outline" onPress={zeroNext}>{step === 1 ? 'Next' : 'Done'}</Button>
              <Button kind="plain" onPress={() => setStep(0)}>Cancel</Button>
            </>
          )}
          {!!said && <Body tone="ok">{said}</Body>}
        </Card>
      )}
      <Problem>{problem}</Problem>
      <Notice tone="info">{FALL_WORDS.limit}</Notice>
    </Screen>
  );
}
