// Apple's own markup screen on a copy of a file (the app's small iPhone module, modules/plan-markup). Only an iPhone or iPad has it; the module is looked for
// only when first needed and never in safe mode, and a build without it (Android, or an older iPhone build) simply does not offer Mark up.
import { Platform } from 'react-native';
import { SAFE_MODE } from './crash';

type Native = { markUp(fileUri: string): Promise<string | null> };
let found: Native | null | undefined;
const native = (): Native | null => {
  if (Platform.OS !== 'ios' || SAFE_MODE) return null;
  if (found === undefined) {
    try { found = (require('expo') as typeof import('expo')).requireOptionalNativeModule<Native>('PlanMarkup'); } catch { found = null; }
  }
  return found;
};
export const canMarkUp = () => !!native();
// Opens the markup tools on the file at `fileUri` (it is never changed). → where the marked-up copy is, or null when nothing was drawn.
export async function markUp(fileUri: string): Promise<string | null> {
  const n = native();
  if (!n) throw new Error('This phone cannot mark up a file.');
  return (await n.markUp(fileUri)) || null;
}
