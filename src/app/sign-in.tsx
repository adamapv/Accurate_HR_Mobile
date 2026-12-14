// Signing in: the company code first, then an email and PIN, as on the web. With a code the app is told nothing about the company (no name, no logo).
import { Image } from 'react-native';
import { useEffect, useState } from 'react';
import { Redirect } from 'expo-router';
import { useSession } from '@/lib/session';
import { APP_ENV } from '@/lib/config';
import { Body, Button, Field, Notice, Problem, Screen, Title } from '@/ui';

export default function SignIn() {
  const { state, api, tenantCode, lastEmail, setTenantCode, signIn } = useSession();
  const [code, setCode] = useState('');
  const [email, setEmail] = useState(lastEmail);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  // "Forgotten your PIN?" is offered only where the Worker can send the email (bootstrap-check says so, and says nothing else about the company).
  const [canReset, setCanReset] = useState(false);
  const [told, setTold] = useState('');
  useEffect(() => {
    if (!tenantCode) { setCanReset(false); return; }
    let live = true;
    api<{ can_reset_pin?: boolean }>('/bootstrap-check').then(r => { if (live) setCanReset(r.can_reset_pin === true); }).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantCode]);
  if (state.status === 'signedIn') return <Redirect href="/" />;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setProblem('');
    try { await fn(); } catch (e) { setProblem(e instanceof Error ? e.message : 'Something went wrong. Try again.'); }
    setBusy(false);
  };
  // The code is checked before it is kept: a code nobody has is told so here, not after the PIN.
  const useCode = () => run(async () => {
    const c = code.trim().toLowerCase();
    if (!c) throw new Error('Enter your company code.');
    await setTenantCode(c);
    try { await api('/bootstrap-check'); } catch (e) { await setTenantCode(null); throw new Error(e instanceof Error && /not found/i.test(e.message) ? 'No company has that code. Check it with your office.' : e instanceof Error ? e.message : 'Try again.'); }
  });
  // The answer is the same whether or not the email is on a record, so nothing is learned about who works where. The link in the email opens the web app, where the new PIN is chosen.
  const forgot = () => run(async () => {
    setTold('');
    if (!email.trim()) throw new Error('Enter the email you sign in with, then ask again.');
    const r = await api<{ message: string }>('/forgot-pin', { method: 'POST', body: { email: email.trim().toLowerCase() } });
    setTold(r.message);
  });
  const submit = () => run(async () => {
    if (!email.trim() || !pin) throw new Error('Enter your email and PIN.');
    await signIn(email.trim().toLowerCase(), pin);
  });

  return (
    <Screen centered>
      <Image source={require('../../assets/images/icon.png')} style={{ width: 72, height: 72, borderRadius: 18 }} accessibilityIgnoresInvertColors />
      <Title>AccurateHR</Title>
      {APP_ENV !== 'production' && <Body tone="muted">Staging build: for testing only.</Body>}
      {!tenantCode ? (
        <>
          <Body tone="muted">Enter the company code your office gave you.</Body>
          <Field label="Company code" value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} returnKeyType="go" onSubmitEditing={useCode} />
          <Problem>{problem}</Problem>
          <Button onPress={useCode} busy={busy}>Continue</Button>
        </>
      ) : (
        <>
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="username" autoComplete="email" />
          <Field label="PIN" value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry maxLength={8} textContentType="password" returnKeyType="go" onSubmitEditing={submit} />
          <Problem>{problem}</Problem>
          {!!told && <Notice tone="ok">{told}</Notice>}
          <Button onPress={submit} busy={busy}>Sign in</Button>
          {canReset && <Button kind="plain" onPress={forgot} disabled={busy}>Forgotten your PIN?</Button>}
          <Button kind="plain" onPress={() => { setProblem(''); setTold(''); setPin(''); setEmail(''); void setTenantCode(null); }} disabled={busy}>Not your company?</Button>
        </>
      )}
    </Screen>
  );
}
