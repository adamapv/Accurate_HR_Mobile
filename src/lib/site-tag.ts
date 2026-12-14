// The site tag a phone was last tapped on (a sticker at a site whose link opens the app: https://…/tag/<id>, or accuratehr://tag/<id>).
// Only the tag's id is held, in memory, until Home has shown it and the person closes it: a tag tapped while signed out is still there after sign-in.
// It names no company, job or person; what it leads to is asked of the Worker by whoever is signed in, and the Worker decides (shared/field-core.js has the rules).
// No React Native in here, so Node tests it.
type Listener = () => void;
let tapped = '';
const listeners = new Set<Listener>();
const tell = () => { for (const l of listeners) l(); };

// Holds a tag's id (the caller has already read it out of the link with the shared siteTagIdFrom, which gives '' for anything that is not one). → whether it was held.
export function tapSiteTag(id: string): boolean {
  if (!id) return false;
  tapped = id; tell();
  return true;
}
export function clearSiteTag() { if (tapped) { tapped = ''; tell(); } }
export const tappedSiteTag = () => tapped;
export function onSiteTag(l: Listener) { listeners.add(l); return () => { listeners.delete(l); }; }
