// Notifications from the Worker to this phone. Once someone is signed in and the phone allows notifications, the app tells the Worker the token the phone's
// own push service knows it by; the Worker sends to it, and takes it over for whoever registers it last, so a phone that changes hands stops getting the last
// person's. On sign-out the token is removed. A build with no push service set up has no token, and nothing here happens. Tapping a notification opens the
// screen its link names (src/lib/links.ts); a chat opens that chat.
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { SAFE_MODE } from './crash';
import type { Api } from './api-core';
import { APP_VERSION, HAS_PUSH, HAS_PUSH_IOS } from './config';
import { screenFor } from './links';

// The phone's notifications are loaded only when first needed, and never in safe mode.
const N = () => require('expo-notifications') as typeof import('expo-notifications');

// The channel the Worker's notifications arrive on (Android), made once.
export const PUSH_CHANNEL = { id: 'general', name: 'Notifications' };

// Switched off on this phone by the person (More): kept until they sign out, so a restart does not turn it back on.
const OFF_KEY = 'push_off';
export const clearPushOff = () => SecureStore.deleteItemAsync(OFF_KEY).catch(() => {});

let registered: string | null = null;   // the token the Worker has for this phone, while someone is signed in

// Whether the phone will show notifications, asking once if it has not been asked.
async function allowed(): Promise<boolean> {
  const now = await N().getPermissionsAsync();
  if (now.granted) return true;
  if (!now.canAskAgain) return false;
  return (await N().requestPermissionsAsync()).granted;
}

export async function registerForPush(api: Api): Promise<void> {
  try {
    // An iPhone registers only in a build made with IOS_PUSH=1 (app.config.js), once the Worker sends through Apple's push service and takes platform "ios".
    const os = Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : '';
    if ((await SecureStore.getItemAsync(OFF_KEY).catch(() => null)) === '1') return;
    if (SAFE_MODE || !os || !(os === 'android' ? HAS_PUSH : HAS_PUSH_IOS) || !(await allowed())) return;
    if (os === 'android') await N().setNotificationChannelAsync(PUSH_CHANNEL.id, { name: PUSH_CHANNEL.name, importance: N().AndroidImportance.DEFAULT });
    const token = (await N().getDevicePushTokenAsync()).data;
    if (typeof token !== 'string' || !token || token === registered) return;
    await api('/push/device', { method: 'POST', body: { token, platform: os, app_version: APP_VERSION } });
    registered = token;
  } catch { /* no push service in this build, or no signal: the app works as before */ }
}
export async function unregisterFromPush(api: Api): Promise<void> {
  const token = registered;
  registered = null;
  if (!token) return;
  try { await api('/push/device', { method: 'DELETE', body: { token } }); } catch { /* the Worker moves it to the next person who registers */ }
}

// Where a tapped notification leads: the chat it is about, the screen its link names, or the notifications list.
export function pushTarget(data: Record<string, unknown> | null | undefined): string {
  const link = typeof data?.link === 'string' ? data.link : '';
  const chat = /[#/]chat\?t=([A-Za-z0-9_-]+)/.exec(link);
  if (chat) return `/chat?id=${chat[1]}`;
  return screenFor(link) || '/notifications';
}

// How notifications stand on this phone, for the switch in More: 'subscribed' or 'unsubscribed' is the switch itself; the rest say why there is none.
export type PushState = 'checking' | 'subscribed' | 'unsubscribed' | 'unconfigured' | 'denied' | 'unsupported';
export async function pushState(): Promise<PushState> {
  try {
    const os = Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : '';
    if (SAFE_MODE || !os) return 'unsupported';
    if (!(os === 'android' ? HAS_PUSH : HAS_PUSH_IOS)) return 'unconfigured';
    if ((await SecureStore.getItemAsync(OFF_KEY).catch(() => null)) === '1') return 'unsubscribed';
    const now = await N().getPermissionsAsync();
    if (!now.granted && !now.canAskAgain) return 'denied';
    return registered ? 'subscribed' : now.granted ? 'subscribed' : 'unsubscribed';
  } catch { return 'unsupported'; }
}
// Turn this phone's notifications on or off. Off tells the Worker to stop sending here; on asks the phone's permission if it has not been asked, then registers again.
export async function setPush(api: Api, on: boolean): Promise<void> {
  if (on) { await clearPushOff(); await registerForPush(api); return; }
  await SecureStore.setItemAsync(OFF_KEY, '1');
  await unregisterFromPush(api);
}
