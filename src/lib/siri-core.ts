// Where a Siri shortcut's link leads (accuratehr://siri/<what>). A shortcut only opens a screen, and only one this person's access level has:
// anything else, and anyone not signed in, lands on Home, where the tabs ask for sign-in. No imports, so Node tests it.
type Can = (access: unknown, area: string, need?: string) => boolean;

export const SIRI_LINKS = ['clock', 'po', 'hazard'] as const;

export function siriScreen(what: string | undefined, access: unknown, can: Can): string {
  if (what === 'po' && can(access, 'purchase_orders', 'edit')) return '/pos';
  if (what === 'hazard' && can(access, 'whs')) return '/report-hazard';
  return '/';
}
