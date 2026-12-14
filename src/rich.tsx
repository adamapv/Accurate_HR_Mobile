// Draws AccurateHR's rich text (a SWMS's controls, a policy) as native text. It is cleaned first by the shared sanitizeRich, exactly as the web app does before it
// shows any, and text written before the editor existed (plain lines) is shown as it always was: a bullet a line, or as typed.
import { useState } from 'react';
import { Image, Linking, StyleSheet, Text, View } from 'react-native';
import { isRichText, sanitizeRich } from '@shared/rich-text.js';
import { parseRich, type Block, type Inline } from '@/lib/rich-parse';
import { useTheme } from '@/theme';
import { useSession } from '@/lib/session';
import { API_URL } from '@/lib/config';

// A picture in company news: the Worker serves it only to the people the news is for, so it is fetched with the person's own session, as the web app does.
const PICTURE = '/announcements/picture';
function Pic({ b }: { b: Extract<Block, { kind: 'pic' }> }) {
  const t = useTheme();
  const { sessionId } = useSession();
  const [failed, setFailed] = useState(false);
  const sid = sessionId();
  const ratio = b.width && b.height ? b.width / b.height : 4 / 3;
  if (failed || !sid) return <View style={[styles.pic, { aspectRatio: ratio, backgroundColor: t.surface2, borderColor: t.line }]} accessibilityLabel={b.alt || 'Picture'}><Text style={{ color: t.muted, fontSize: 13, textAlign: 'center' }}>{failed ? 'Couldn’t load the picture. It needs signal.' : ''}</Text></View>;
  return <Image source={{ uri: `${API_URL.replace(/\/+$/, '')}/api/hr${PICTURE}?id=${encodeURIComponent(b.id)}`, headers: { Authorization: `Bearer ${sid}` } }} accessibilityLabel={b.alt || 'Picture'} onError={() => setFailed(true)}
    resizeMode="contain" style={[styles.pic, { aspectRatio: ratio, backgroundColor: t.surface2, borderColor: t.line }, b.small && styles.small]} />;
}

function Runs({ runs, size = 16, bold }: { runs: Inline[]; size?: number; bold?: boolean }) {
  const t = useTheme();
  return (
    <Text style={{ color: t.fg, fontSize: size, lineHeight: Math.round(size * 1.45), fontWeight: bold ? '700' : '400', flexShrink: 1 }}>
      {runs.map((r, i) => (
        <Text key={i} onPress={r.href ? () => { void Linking.openURL(r.href!).catch(() => {}); } : undefined} accessibilityRole={r.href ? 'link' : undefined}
          style={{ fontWeight: r.bold || bold ? '700' : undefined, fontStyle: r.italic ? 'italic' : undefined, textDecorationLine: r.underline || r.href ? 'underline' : undefined, color: r.href ? t.accent2 : undefined }}>{r.text}</Text>
      ))}
    </Text>
  );
}
function Blocks({ blocks }: { blocks: Block[] }) {
  const t = useTheme();
  return (
    <View style={styles.gap}>
      {blocks.map((b, i) => {
        if (b.kind === 'pic') return <Pic key={i} b={b} />;
        if (b.kind === 'break') return <View key={i} style={[styles.rule, { borderColor: t.line }]} />;
        if (b.kind === 'list') return (
          <View key={i} style={styles.gap}>
            {b.items.map((it, j) => (
              <View key={j} style={styles.item}>
                <Text style={{ color: t.muted, fontSize: 16, lineHeight: 23, width: 22 }}>{b.ordered ? `${j + 1}.` : '•'}</Text>
                <View style={styles.itemBody}>{it.runs.some(r => r.text.trim()) && <Runs runs={it.runs} />}{it.blocks.length > 0 && <Blocks blocks={it.blocks} />}</View>
              </View>
            ))}
          </View>
        );
        if (b.kind === 'table') return (
          <View key={i} style={[styles.table, { borderColor: t.line }]}>
            {b.rows.map((row, j) => (
              <View key={j} style={[styles.tr, { borderColor: t.line }]}>
                {row.map((cell, k) => <View key={k} style={[styles.td, { borderColor: t.line, backgroundColor: cell.header ? t.surface2 : undefined }]}><Blocks blocks={cell.blocks} /></View>)}
              </View>
            ))}
          </View>
        );
        return <View key={i} style={{ marginLeft: b.indent * 16 }}><Runs runs={b.runs} size={b.kind === 'h2' ? 19 : b.kind === 'h3' ? 17 : 16} bold={b.kind !== 'p'} /></View>;
      })}
    </View>
  );
}

// `kind` says how text from before the editor is shown: 'bullets' (a line a bullet) or 'text' (as typed).
export function RichText({ value, kind = 'text', pictures }: { value: unknown; kind?: 'bullets' | 'text'; pictures?: boolean }) {
  const t = useTheme();
  if (isRichText(value)) return <Blocks blocks={parseRich(sanitizeRich(value, pictures ? { images: true } : undefined))} />;
  const lines = (Array.isArray(value) ? value.map(String) : String(value ?? '').split('\n')).filter(l => l.trim());
  if (kind === 'bullets') return <Blocks blocks={[{ kind: 'list', ordered: false, items: lines.map(l => ({ runs: [{ text: l }], blocks: [] })) }]} />;
  return <Text style={{ color: t.fg, fontSize: 16, lineHeight: 23 }}>{String(value ?? '')}</Text>;
}

const styles = StyleSheet.create({
  gap: { gap: 6 },
  pic: { width: '100%', borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  small: { width: '50%' },
  item: { flexDirection: 'row' },
  itemBody: { flex: 1, gap: 4 },
  rule: { borderTopWidth: 1, borderStyle: 'dashed', marginVertical: 6 },
  table: { borderWidth: 1, borderRadius: 6 },
  tr: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  td: { flex: 1, padding: 6, borderRightWidth: StyleSheet.hairlineWidth },
});
