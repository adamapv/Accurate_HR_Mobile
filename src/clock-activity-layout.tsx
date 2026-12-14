// The iPhone's lock-screen card while someone is on the clock (a Live Activity; a paired Apple Watch shows it too): what they are on, since when, and a timer
// that counts up by itself. It is not drawn by the app: the function below is handed to iOS as text (the 'widget' directive) and run there with the
// plain values in src/lib/clock-notice-core.ts (clockCard), so it can use only what it is given and the SwiftUI names declared here, and nothing from the app:
// no theme, no session, no imports. Colours are the system's own, so it reads on any lock screen.
import type * as UI from '@expo/ui/swift-ui';
import type * as M from '@expo/ui/swift-ui/modifiers';
import type { LiveActivityEnvironment, LiveActivityLayout } from 'expo-widgets';
import type { ClockCard } from '@/lib/clock-notice-core';

// These exist where the card is drawn (iOS runs it with them in scope); here they are only names, so nothing from the UI kit is loaded into the app.
declare const VStack: typeof UI.VStack, HStack: typeof UI.HStack, Text: typeof UI.Text, Image: typeof UI.Image, Spacer: typeof UI.Spacer;
declare const font: typeof M.font, foregroundStyle: typeof M.foregroundStyle, padding: typeof M.padding, monospacedDigit: typeof M.monospacedDigit, lineLimit: typeof M.lineLimit;

export const clockActivityLayout = (props: ClockCard, env: LiveActivityEnvironment): LiveActivityLayout => {
  'widget';
  const start = new Date(props.startMs);
  const quiet = foregroundStyle({ type: 'hierarchical', style: 'secondary' });
  // Once iOS says the card is out of date it stops counting and says when it started instead.
  const timer = (size: number) => env.isStale
    ? <Text modifiers={[font({ size, weight: 'semibold' }), quiet]}>{props.since}</Text>
    : <Text date={start} dateStyle="timer" modifiers={[font({ size, weight: 'semibold', design: 'rounded' }), monospacedDigit()]} />;
  return {
    banner: (
      <VStack alignment="leading" spacing={4} modifiers={[padding({ all: 16 })]}>
        <HStack spacing={8}>
          <Image systemName="clock.fill" size={16} />
          <Text modifiers={[font({ size: 13, weight: 'semibold' }), quiet]}>On the clock</Text>
          <Spacer />
          <Text modifiers={[font({ size: 13 }), quiet]}>{props.since}</Text>
        </HStack>
        <HStack spacing={8}>
          <Text modifiers={[font({ size: 17, weight: 'bold' }), lineLimit(2)]}>{props.what}</Text>
          <Spacer />
          {timer(28)}
        </HStack>
        {props.note ? <Text modifiers={[font({ size: 12 }), quiet]}>{props.note}</Text> : null}
      </VStack>
    ),
    compactLeading: <Image systemName="clock.fill" size={14} />,
    compactTrailing: timer(14),
    minimal: <Image systemName="clock.fill" size={14} />,
    expandedLeading: <Image systemName="clock.fill" size={20} />,
    expandedCenter: <Text modifiers={[font({ size: 15, weight: 'bold' }), lineLimit(1)]}>{props.what}</Text>,
    expandedTrailing: timer(18),
    expandedBottom: <Text modifiers={[font({ size: 12 }), quiet]}>{props.note || props.since}</Text>,
  };
};
