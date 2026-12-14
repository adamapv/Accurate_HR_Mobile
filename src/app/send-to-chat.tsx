// Send to a chat: the marked-up copy of a plan (src/lib/markup.ts) goes into the chat picked here, as a document (a PDF) or a photo (a picture), by the routes
// a chat's own paperclip and camera use and under the web app's own rules for what a chat takes (shared/chat-core.js). It needs signal. The copy lives in the
// phone's temporary folder and is deleted as soon as it is sent, or when this screen is left without sending.
import { useEffect, useRef, useState } from 'react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { File } from 'expo-file-system';
import { can } from '@shared/access.js';
import { CHAT_DOC_FAILED, CHAT_PHOTO_FAILED, chatDocDraft, chatDocProblem, chatDocUploadPath, chatFileType, chatName, chatPhotoDraft, chatRows } from '@shared/chat-core.js';
import { ApiError } from '@/lib/api-core';
import { API_URL } from '@/lib/config';
import { drop, take } from '@/lib/handoff';
import { MARKUP_WORDS, imageType, type MarkedUp } from '@/lib/markup-core';
import { dropFile } from '@/lib/open-file';
import { useSession } from '@/lib/session';
import { useRead } from '@/lib/use-read';
import { Avatar, Body, Empty, Field, List, Notice, Problem, Row, Screen, Title } from '@/ui';
import type { ChatThreadRow } from './chats';

export default function SendToChat() {
  const { state, api, sessionId, changed } = useSession();
  const { file: token } = useLocalSearchParams<{ file: string }>();
  const [what] = useState(() => take<MarkedUp>(token));
  const threads = useRead<{ me: string; threads: ChatThreadRow[] }>('/chat/threads');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const sent = useRef(false);
  // Leaving without sending throws the copy away, so nothing of one person's is left on the phone.
  useEffect(() => () => { drop(token); if (!sent.current) dropFile(what?.uri); }, [token, what]);
  if (state.status !== 'signedIn' || !can(state.me.access, 'chat', 'edit')) return <Redirect href="/" />;

  const send = async (t: ChatThreadRow) => {
    if (!what) return;
    setProblem('');
    let size = 0;
    try { const f = new File(what.uri); if (!f.exists) throw new Error('gone'); size = f.size || 0; } catch { return setProblem(MARKUP_WORDS.gone); }
    if (what.kind === 'pdf') { const bad = chatDocProblem({ name: what.name, size }, true) as string; if (bad) return setProblem(bad); }
    setBusy(t.id);
    const sid = sessionId(), root = `${API_URL.replace(/\/+$/, '')}/api/hr`, auth: Record<string, string> = sid ? { Authorization: `Bearer ${sid}` } : {};
    const ref = `app${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    const failed = what.kind === 'pdf' ? CHAT_DOC_FAILED as string : CHAT_PHOTO_FAILED as string;
    try {
      const bytes = await (await fetch(what.uri)).blob();
      const up = what.kind === 'pdf'
        ? await fetch(`${root}${chatDocUploadPath(what.name) as string}`, { method: 'PUT', body: bytes, headers: { 'content-type': chatFileType(what.name) as string, ...auth } })
        : await fetch(`${root}/chat/photo`, { method: 'PUT', body: bytes, headers: { 'content-type': imageType(what.name), ...auth } });
      const j = await up.json().catch(() => ({})) as { ok?: boolean; error?: string; file_key?: string; file_name?: string; photo_key?: string };
      const key = what.kind === 'pdf' ? j.file_key : j.photo_key;
      if (!up.ok || j.ok === false || !key) throw new Error(j.error ? j.error.charAt(0).toUpperCase() + j.error.slice(1) : failed);
      await api(`/chat/threads/${t.id}/messages`, { method: 'POST', body: what.kind === 'pdf' ? chatDocDraft({ key, name: j.file_name || what.name, ref, reply: null }) : chatPhotoDraft({ key, ref, caption: what.name, reply: null }) });
      sent.current = true; dropFile(what.uri); changed();
      router.replace({ pathname: '/chat', params: { id: t.id } });
    } catch (e) {
      setProblem((e instanceof ApiError && e.offline) || e instanceof TypeError ? MARKUP_WORDS.noSignal : e instanceof Error ? e.message : failed);
      setBusy('');
    }
  };

  const shown = chatRows(threads.data?.threads, q) as ChatThreadRow[];
  return (
    <Screen>
      <Title>{MARKUP_WORDS.title}</Title>
      {!what ? <Notice tone="warn">{MARKUP_WORDS.gone}</Notice> : (
        <>
          <Body tone="muted">{what.name}</Body>
          <Body tone="muted">{MARKUP_WORDS.hint}</Body>
          <Field label="Search chats" placeholder="A name or a group" value={q} onChangeText={setQ} autoCorrect={false} />
          <Problem>{problem || threads.error}</Problem>
          {!threads.data ? (threads.error ? null : <Body tone="muted">Loading…</Body>)
            : shown.length === 0 ? <Empty icon="chatbubbles-outline">{q.trim() ? 'No chats match that.' : 'No chats yet.'}</Empty>
            : <List>{shown.map((t, n) => { const name = chatName(t) as string; return (
              <Row key={t.id} title={name} sub={busy === t.id ? MARKUP_WORDS.sending : null} right={<Avatar name={name} size={32} />} last={n === shown.length - 1} onPress={busy ? undefined : () => { void send(t); }} />
            ); })}</List>}
        </>
      )}
    </Screen>
  );
}
