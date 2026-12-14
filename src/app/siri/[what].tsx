// A Siri shortcut's link opens here ("clock on", "raise a PO", "report a hazard": plugins/siri/AppShortcuts.swift). It reads nothing and does nothing
// itself: it sends the person on to the screen, if their access level has it, and otherwise to Home. Clocking on and off are Home's own buttons.
import { Redirect, useLocalSearchParams, type Href } from 'expo-router';
import { can } from '@shared/access.js';
import { useSession } from '@/lib/session';
import { siriScreen } from '@/lib/siri-core';

export default function Siri() {
  const { what } = useLocalSearchParams<{ what: string }>();
  const { state } = useSession();
  if (state.status === 'loading') return null;
  if (state.status !== 'signedIn') return <Redirect href="/" />;
  return <Redirect href={siriScreen(what, state.me.access, can) as Href} />;
}
