// The fall gauge's rules, with nothing from React Native in them so scripts/test-fall.mjs can run them in Node. The phone lies with its long edge along the
// pipe (flat on its back or standing on its side: either way its long axis follows the pipe), and gravity says how far that axis is off level.
// Every angle here is in degrees, and a fall is said the way a plumber says it: 1 in 60.

export type Gravity = { x: number; y: number; z: number };
export type Verdict = 'flat' | 'ok' | 'steep';

// How far the phone's long edge is off level, from what its accelerometer reads. Signed: which way is up differs between phones, so only its size is shown,
// but the sign is kept so the zero below works. → null when there is nothing to go on (the phone in free fall, or a reading that is not a number).
export function tiltOf(g: Gravity | null | undefined): number | null {
  if (!g || ![g.x, g.y, g.z].every(Number.isFinite)) return null;
  const len = Math.hypot(g.x, g.y, g.z);
  if (len < 0.2) return null;
  return Math.asin(Math.max(-1, Math.min(1, g.y / len))) * 180 / Math.PI;
}

// A reading settles instead of jittering: each new one moves the shown figure a fifth of the way. The first reading is taken as it is.
export const SMOOTHING = 0.2;
export function smooth(shown: number | null, next: number, k = SMOOTHING): number {
  return shown === null || !Number.isFinite(shown) ? next : shown + (next - shown) * k;
}

// The phone's own error, found without needing anything level: read it one way, turn it end for end on the same spot and read it again. The slope of the
// spot swaps sign and the phone's error does not, so the error is the middle of the two.
export const zeroFrom = (oneWay: number, otherWay: number) => (oneWay + otherWay) / 2;
// A zero bigger than this is not a phone's error: it was not turned end for end, or it moved.
export const ZERO_LIMIT = 3;
export const zeroIsSane = (zero: number) => Number.isFinite(zero) && Math.abs(zero) <= ZERO_LIMIT;

// Under this the gauge says Level: no phone can tell less (about 1 in 1100).
export const LEVEL_UNDER = 0.05;
// A fall as its figures: `oneIn` (58 for 1 in 58; null when level), percent and millimetres per metre.
export function fallOf(deg: number): { level: boolean; oneIn: number | null; percent: number; mmPerM: number } {
  const a = Math.abs(deg);
  if (!Number.isFinite(a) || a < LEVEL_UNDER) return { level: true, oneIn: null, percent: 0, mmPerM: 0 };
  const rise = Math.tan(a * Math.PI / 180);
  return { level: false, oneIn: 1 / rise, percent: rise * 100, mmPerM: rise * 1000 };
}
// "1:58" for the big figure (the dot display has a colon and no letters); steeper than 1 in 10 keeps one decimal. Level is "0".
export function fallFigure(deg: number): string {
  const f = fallOf(deg);
  if (f.level || f.oneIn === null) return '0';
  return `1:${f.oneIn < 10 ? f.oneIn.toFixed(1) : String(Math.round(f.oneIn))}`;
}
// The same in words, for the line under the figure and for a screen reader.
export function fallWords(deg: number): string {
  const f = fallOf(deg);
  if (f.level || f.oneIn === null) return 'Level';
  return `1 in ${f.oneIn < 10 ? f.oneIn.toFixed(1) : Math.round(f.oneIn)} · ${f.percent.toFixed(1)}% · ${Math.round(f.mmPerM)} mm in a metre`;
}

// The falls offered. A fall of the person's own is typed as the number after "1 in".
export const TARGETS = [{ key: '40', label: '1 in 40' }, { key: '60', label: '1 in 60' }, { key: '100', label: '1 in 100' }] as const;
export const OWN_MIN = 5, OWN_MAX = 500;
// What was typed as a fall of their own → the number, or null when it is not one the gauge can aim at.
export function ownTarget(typed: string): number | null {
  const n = Number(String(typed || '').trim().replace(/^1\s*(?:in|:)\s*/i, ''));
  return Number.isFinite(n) && n >= OWN_MIN && n <= OWN_MAX ? n : null;
}
export const targetAngle = (oneIn: number) => Math.atan(1 / oneIn) * 180 / Math.PI;

// How close counts as on the fall: a tenth of a degree either side, which is about what a phone can tell (under 2 mm in a metre).
export const TOLERANCE = 0.1;
export function judge(deg: number, oneIn: number): Verdict {
  const off = Math.abs(deg) - targetAngle(oneIn);
  return off < -TOLERANCE ? 'flat' : off > TOLERANCE ? 'steep' : 'ok';
}
export const VERDICT_WORDS: Record<Verdict, string> = { flat: 'Too flat', ok: 'On the fall', steep: 'Too steep' };

export const FALL_WORDS = {
  title: 'Fall gauge',
  row: 'Fall gauge',
  rowSub: 'Check a pipe’s fall with your phone',
  how: 'Lay the long edge of your phone along the pipe. If the camera sticks out of the back, stand the phone on its side edge instead.',
  limit: 'A quick check, good to about 2 mm in a metre. It does not replace a level or a laser.',
  zero: 'Zero the phone',
  zeroOne: 'Lay the phone on a firm spot, keep it still and press Next.',
  zeroTwo: 'Now turn it end for end on the same spot, keep it still and press Done.',
  zeroDone: 'Zeroed. It lasts until the app is closed.',
  zeroBad: 'That didn’t work: the two readings were too far apart. Keep the phone on the same spot and only turn it end for end.',
  zeroClear: 'Clear the zero',
  none: 'This phone has no sensor the gauge can read.',
  safe: 'The gauge is off while the app is in safe mode.',
  own: 'My own',
  ownLabel: 'Fall: 1 in',
  ownBad: `Type a number from ${OWN_MIN} to ${OWN_MAX}.`,
};
