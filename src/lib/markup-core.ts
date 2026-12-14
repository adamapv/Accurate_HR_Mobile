// Marking up a plan (iPhone and iPad): which files can be drawn on, what the marked-up copy is called, and how it goes into a chat. Nothing from React Native
// in here, so scripts/test-markup.mjs runs it in Node. The drawing itself is Apple's own markup screen (modules/plan-markup); what a chat takes is the web
// app's own rule (shared/chat-core.js), which the send screen asks, never this file.
export const MARKUP_WORDS = {
  open: 'Open',
  markUp: 'Mark up and send to a chat',
  cancel: 'Cancel',
  fetching: 'Fetching…',
  nothing: 'Nothing was drawn, so there is nothing to send.',
  failed: 'Couldn’t open the markup tools.',
  title: 'Send to a chat',
  hint: 'Choose the chat the marked-up copy goes to. The original is not changed.',
  sending: 'Sending…',
  gone: 'The marked-up copy is no longer on this phone. Mark it up again.',
  noSignal: 'No signal. Sending a marked-up copy needs signal.',
};
const ext = (name: string) => (/\.([A-Za-z0-9]{2,5})$/.exec(String(name || ''))?.[1] || '').toLowerCase();
// What kind of file can be marked up: a PDF, or a picture a chat takes as a photo. '' for anything else (a Word file, a drawing file), which only opens.
export type MarkupKind = 'pdf' | 'image' | '';
export function markupKind(name: string): MarkupKind {
  const e = ext(name);
  return e === 'pdf' ? 'pdf' : e === 'jpg' || e === 'jpeg' || e === 'png' ? 'image' : '';
}
// A picture's type by its name, for the upload.
export const imageType = (name: string) => (ext(name) === 'png' ? 'image/png' : 'image/jpeg');
// What the marked-up copy is called in the chat: the original's name with "(marked up)", and the extension the copy really has (a picture can come back as another kind).
export function markedUpName(original: string, copyUri: string): string {
  const e = ext(String(copyUri || '').split(/[?#]/)[0]) || ext(original);
  const base = String(original || 'file').replace(/\.[A-Za-z0-9]{2,5}$/, '').trim() || 'file';
  return `${base} (marked up)${e ? `.${e}` : ''}`;
}
// What is handed from the documents screen to the chat picker: where the copy is on the phone, what it is called, and which way it is sent.
export type MarkedUp = { uri: string; name: string; kind: 'pdf' | 'image' };
export function markedUp(original: string, copyUri: string | null | undefined): MarkedUp | null {
  if (!copyUri) return null;
  const name = markedUpName(original, copyUri), kind = markupKind(name);
  return kind ? { uri: copyUri, name, kind } : null;
}
