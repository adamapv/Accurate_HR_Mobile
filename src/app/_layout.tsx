import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider } from '@/lib/session';
import { LockProvider } from '@/lock';
import { ThemeProvider, useDisplay } from '@/theme';
// Loaded here, by the first file the app runs, so an error anywhere after it is written down.
import { markStarting, noteCrash, startedCleanly } from '@/lib/crash';
import { AppState } from 'react-native';
import { APP_BUILD } from '@/lib/config';
import { Body, Button, Glow, Screen, Title } from '@/ui';
import { View } from 'react-native';
import { column, useWide } from '@/lib/layout';
import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';

// A screen that broke while drawing shows this in its place, with a way to try again, and the error is written down for the More tab.
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => { noteCrash(error, false); }, [error]);
  return (
    <Screen centered>
      <Title>Something went wrong</Title>
      <Body tone="muted">This screen hit a problem. Try again, or go back and come in another way.</Body>
      <Body tone="muted">{String(error?.message || error).slice(0, 300)}</Body>
      <Body tone="muted">{`Version ${APP_BUILD}`}</Body>
      <Button onPress={() => { void retry(); }}>Try again</Button>
    </Screen>
  );
}

// The navigator and the lock, drawn in the person's colours (so they sit inside the theme).
function Navigator() {
  const { t, mode, calm } = useDisplay();
  const wide = useWide();
  return (
    <>
      <StatusBar style={mode === 'light' ? 'dark' : 'light'} />
      {/* On an iPad held upright the whole app is one centred column, and on its side it fills the screen (src/lib/layout-core.ts); on a phone this changes nothing. */}
      <View style={{ flex: 1, backgroundColor: t.bg }}>
        <Glow />
        <View style={[{ flex: 1 }, !wide && column]}>
          <LockProvider>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg }, animation: calm ? 'none' : 'slide_from_right', gestureEnabled: true }} />
          </LockProvider>
        </View>
      </View>
    </>
  );
}

let marked = false;
export default function RootLayout() {
  if (!marked) { marked = true; markStarting(); }
  // Open for a few seconds with nothing gone wrong: this start counts as a good one (src/lib/crash.ts).
  useEffect(() => {
    const timer = setTimeout(startedCleanly, 4000);
    const sub = AppState.addEventListener('change', s => { if (s === 'background') startedCleanly(); });
    return () => { clearTimeout(timer); sub.remove(); };
  }, []);
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <ThemeProvider>
          <Navigator />
        </ThemeProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
