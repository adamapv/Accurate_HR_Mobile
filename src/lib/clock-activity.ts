// The iPhone's lock-screen card while on the clock (a Live Activity): put up, changed and taken down here. Only an iPhone build made with IOS_LOCK_CLOCK=1
// has it (app.config.js: the build then carries the card's own small target); every other build, Android, and safe mode do nothing here and keep the
// notification. The package is loaded only when first needed, and never in safe mode. What the card says is clockCard in clock-notice-core.ts.
import { Platform } from 'react-native';
import { SAFE_MODE } from './crash';
import { HAS_LOCK_CLOCK } from './config';
import { CLOCK_ACTIVITY, CLOCK_CARD_HOURS, type ClockCard } from './clock-notice-core';

export const LOCK_CLOCK = Platform.OS === 'ios' && HAS_LOCK_CLOCK && !SAFE_MODE;

type Factory = import('expo-widgets').LiveActivityFactory<ClockCard>;
let made: Factory | null = null;
const factory = (): Factory => {
  if (!made) {
    const W = require('expo-widgets') as typeof import('expo-widgets');
    const { clockActivityLayout } = require('../clock-activity-layout') as typeof import('../clock-activity-layout');
    made = W.createLiveActivity<ClockCard>(CLOCK_ACTIVITY, clockActivityLayout);
  }
  return made;
};
const staleAt = (card: ClockCard) => new Date(card.startMs + (CLOCK_CARD_HOURS * 60 - 5) * 60000);

// Shows `card`: the one already up is changed (also one left up by an earlier run of the app), any extra is taken down, and a new one is started when none is up.
// Tapping it opens the app on Home. → whether a card is up; false when the phone will not show one (Live Activities off in Settings, or an older iOS).
export async function showClockActivity(card: ClockCard): Promise<boolean> {
  if (!LOCK_CLOCK) return false;
  try {
    const [first, ...rest] = factory().getInstances();
    for (const extra of rest) await extra.end('immediate').catch(() => {});
    if (first) await first.update(card, staleAt(card));
    else factory().start(card, undefined, staleAt(card));
    return true;
  } catch { return false; }
}
// Takes every card down at once (clocked off, signed out, another company).
export async function endClockActivity(): Promise<void> {
  if (!LOCK_CLOCK) return;
  try { for (const a of factory().getInstances()) await a.end('immediate').catch(() => {}); } catch { /* none up */ }
}
