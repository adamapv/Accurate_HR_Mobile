// How wide the app's content gets. On a phone it fills the screen; on an iPad (or any wide screen) it stays one column of at most this many points, in the middle,
// so lines stay short enough to read and nothing is stretched across a tablet. 720 is nearly the whole width of an iPad held upright, and a phone is narrower.
export const MAX_WIDTH = 720;

// The space on each side of that column on a screen this wide (none on a phone).
export function gutterFor(width: number, max: number = MAX_WIDTH): number {
  return width > max ? Math.floor((width - max) / 2) : 0;
}
