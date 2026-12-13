// The tab bar: Home, Job card, Safety, My week and More, as in the web Field view. Nothing here opens for someone who is not signed in.
import { StyleSheet, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/tabs';
import { feel } from '@/lib/haptics';
import { ClockNotice } from '@/clock-notice';
import { ClockStrip } from '@/clock-strip';
import { daysToSend, planJobCard } from '@shared/field-core.js';
import { applyToWeek } from '@shared/offline-queue.js';
import { useRead } from '@/lib/use-read';
import { localToday } from '@/lib/dates';
import { PushTaps } from '@/push-taps';
import { SAFE_MODE } from '@/lib/crash';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/lib/session';
import { useWide, SIDEBAR_WIDTH } from '@/lib/layout';
import { useOutbox } from '@/lib/use-outbox';
import { Body, Button, Loading, Screen, Title } from '@/ui';
import { useDisplay, useTheme } from '@/theme';

export default function TabsLayout() {
  const { state, retry, signOut } = useSession();
  const t = useTheme();
  const { mode } = useDisplay();
  const dock = mode === 'light' ? t.surface : '#161625';   // the dock follows Sunlight mode
  const queued = useOutbox();
  const failed = queued.filter(e => e.status === 'failed').length;
  // Badges, as on the web: Job card while a day needs submitting, Safety for the policies still to read and the statements still to sign on to.
  const signedIn = state.status === 'signedIn';
  const week = useRead<Record<string, unknown>>(signedIn ? `/timesheets/mine?date=${localToday()}` : null);
  const todos = useRead<{ policies?: unknown[]; swms_unsigned?: unknown[] }>(signedIn ? '/todos' : null);
  const toSend = week.data ? (daysToSend(applyToWeek(week.data, queued, planJobCard), localToday()) as string[]).length : 0;
  const safetyDue = (todos.data?.policies?.length || 0) + (todos.data?.swms_unsigned?.length || 0);
  const insets = useSafeAreaInsets();
  const wide = useWide();
  if (state.status === 'loading') return <Loading />;
  if (state.status === 'signedOut') return <Redirect href="/sign-in" />;
  if (state.status === 'unreachable') {
    return (
      <Screen centered>
        <Title>Can’t reach AccurateHR</Title>
        <Body tone="muted">{state.message}</Body>
        <Button onPress={retry}>Try again</Button>
        <Button kind="plain" onPress={() => { void signOut(); }}>Sign out</Button>
      </Screen>
    );
  }
  if (state.me.employee.must_change_pin) return <Redirect href="/change-pin" />;
  // The tab someone is on has its icon filled, on a soft pill of the app's colour; the others are outlines.
  const icon = (name: string) => ({ color, focused }: { color: ColorValue; size: number; focused: boolean }) => (
    <View style={{ width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? 'rgba(84,104,255,0.26)' : 'transparent' }}>
      <Ionicons name={(focused ? name : `${name}-outline`) as keyof typeof Ionicons.glyphMap} color={typeof color === 'string' ? color : undefined} size={22} />
    </View>
  );
  return (
    <>
    {!SAFE_MODE && <ClockNotice />}
    {!SAFE_MODE && <PushTaps />}
    <Tabs screenListeners={{ tabPress: () => feel.pick() }} screenOptions={{ headerShown: false, tabBarActiveTintColor: t.accent2, tabBarInactiveTintColor: t.muted, tabBarStyle: wide ? { width: SIDEBAR_WIDTH, paddingTop: 24, paddingHorizontal: 12, backgroundColor: dock, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: t.line } : { position: 'absolute', marginHorizontal: 14, bottom: Math.max(insets.bottom, 10) + 4, height: 74, paddingTop: 8, paddingBottom: 12, borderRadius: 37, backgroundColor: dock, borderTopWidth: StyleSheet.hairlineWidth, borderWidth: StyleSheet.hairlineWidth, borderColor: t.line, borderTopColor: t.line, shadowColor: '#000000', shadowOpacity: mode === 'light' ? 0.18 : 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 18 }, tabBarPosition: wide ? 'left' : 'bottom', tabBarLabelStyle: wide ? { fontSize: 16, fontWeight: '800' } : { fontSize: 11, fontWeight: '800', marginTop: 2, lineHeight: 14 }, tabBarItemStyle: wide ? { borderRadius: 14, paddingVertical: 6 } : { paddingVertical: 0, height: 54 }, tabBarIconStyle: wide ? undefined : { height: 30, marginTop: 0 }, tabBarLabelPosition: wide ? 'beside-icon' : 'below-icon', tabBarHideOnKeyboard: true, animation: 'fade', sceneStyle: { backgroundColor: t.bg } }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home'), tabBarBadge: failed || undefined }} />
      <Tabs.Screen name="day" options={{ title: 'Job card', tabBarIcon: icon('time'), tabBarBadge: toSend || undefined, tabBarAccessibilityLabel: toSend ? 'Job card. You have time to submit' : undefined }} />
      <Tabs.Screen name="safety" options={{ title: 'Safety', tabBarIcon: icon('shield-checkmark'), tabBarBadge: safetyDue ? (safetyDue > 99 ? '99+' : safetyDue) : undefined }} />
      <Tabs.Screen name="week" options={{ title: 'My week', tabBarIcon: icon('calendar') }} />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: icon('ellipsis-horizontal-circle') }} />
    </Tabs>
    <ClockStrip />
    </>
  );
}
