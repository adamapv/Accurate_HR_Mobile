// A note, and photos, on a finished task (driver's Today's tasks). Photos need signal (each is sent to the Worker first and named by the key that comes back); the words alone wait
// on the phone in the outbox with no signal. Kept apart from src/tasks.tsx so that card sends nothing straight to the Worker.
import { useState } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { DONE_NOTE_MAX, TASK_WORDS, taskTitle } from '@shared/task-core.js';
import { useSession } from '@/lib/session';
import type { TaskRow } from '@/lib/tasks-core';
import { uploadPhoto } from '@/lib/upload';
import { radius, space, useTheme } from '@/theme';
import { Body, Button, Field, Problem } from '@/ui';

// A note, and photos, on a finished task. Photos need signal (each is sent first); the words alone wait on the phone with no signal.
export function NotePanel({ row, busy, onSend, onClose }: { row: TaskRow; busy: boolean; onSend: (body: { done_note: string; done_files: { key: string; name: string }[] }) => void; onClose: () => void }) {
  const { api, sessionId } = useSession();
  const [note, setNote] = useState(row.done_note || '');
  const [files, setFiles] = useState<{ key: string; name: string }[]>(row.done_files || []);
  const t = useTheme();
  const [up, setUp] = useState(false);
  const [problem, setProblem] = useState('');
  const snap = async (camera: boolean) => {
    setProblem('');
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setProblem(camera ? 'Allow the camera to take a photo.' : 'Allow access to your photos to add one.');
    const shot = camera ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (shot.canceled || !shot.assets?.[0]) return;
    setUp(true);
    try {
      const a = shot.assets[0], name = a.fileName || `photo-${files.length + 1}.jpg`;
      setFiles(f => [...f, { name, key: '' }]);
      const key = await uploadPhoto(api, sessionId(), a.uri, a.mimeType || 'image/jpeg', '/documents/upload-url', name);
      setFiles(f => [...f.slice(0, -1), { name, key }]);
    } catch (e) { setFiles(f => f.slice(0, -1)); setProblem(e instanceof Error ? e.message : 'Upload failed. Try again.'); }
    setUp(false);
  };
  return (
    <View style={[styles.panel, { backgroundColor: t.surface, borderColor: t.line }]}>
      <Text style={[styles.panelTitle, { color: t.fg }]}>{`${TASK_WORDS.addNote}: ${taskTitle(row) as string}`}</Text>
      <Field label="Note" value={note} onChangeText={setNote} maxLength={DONE_NOTE_MAX} multiline />
      {files.filter(f => f.key).map(f => <Body key={f.key} tone="muted">{f.name}</Body>)}
      <Button kind="plain" icon="camera-outline" busy={up} onPress={() => { void snap(true); }}>Take a photo</Button>
      <Button kind="plain" icon="images-outline" disabled={up} onPress={() => { void snap(false); }}>Add a photo</Button>
      <Problem>{problem}</Problem>
      <Button busy={busy} disabled={up} onPress={() => onSend({ done_note: note, done_files: files.filter(f => f.key) })}>Save</Button>
      <Button kind="plain" onPress={onClose}>Back</Button>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.xl, borderWidth: 2, padding: space.lg, gap: space.md },
  panelTitle: { fontSize: 20, lineHeight: 26, fontWeight: '800' },
});
