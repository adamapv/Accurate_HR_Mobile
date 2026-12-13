// How wide the app's content gets. On a phone it fills the screen; on an iPad (or any wide screen) it stays one column of at most this many points, in the middle,
// so lines stay short enough to read and nothing is stretched across a tablet. 720 is nearly the whole width of an iPad held upright, and a phone is narrower.
export const MAX_WIDTH = 720;

// The space on each side of that column on a screen this wide (none on a phone).
export function gutterFor(width: number, max: number = MAX_WIDTH): number {
  return width > max ? Math.floor((width - max) / 2) : 0;
}

// A wide screen (an iPad or any tablet, held either way up, or a phone on its side that is as wide): the tab bar becomes a side bar and a screen may lay out two panes.
// Below this it is the phone layout, exactly. An iPad upright is 744 to 834 wide, so it stays in the centred column; on its side it is 1024 or more, so it is wide.
export const WIDE_FROM = 900;
// The most a wide screen's content spreads before it is held in the middle (the side bar is not part of it).
export const WIDE_MAX = 1120;
export function isWide(width: number): boolean { return width >= WIDE_FROM; }
// The side bar a wide screen's tabs sit in: a slim rail of icons, or opened out with the names beside them.
export const SIDEBAR_RAIL = 84;
export const SIDEBAR_OPEN = 230;
export const SIDEBAR_WIDTH = SIDEBAR_RAIL;
