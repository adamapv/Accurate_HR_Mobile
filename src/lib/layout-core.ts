// How wide the app's content gets. On a phone it fills the screen; on an iPad (or any wide screen) it stays one column of at most this many points, in the middle,
// so lines stay short enough to read and nothing is stretched across a tablet. 800 is nearly the whole width of an iPad held upright (744 to 834), so there is only a thin margin there, and a phone is narrower.
export const MAX_WIDTH = 800;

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

// How a screen opened over the tabs lays itself out in two columns on a wide screen. `isHeading` says, for each thing the screen is made of in order, whether it is a heading
// (a heading starts a section). What comes before the first heading (the title and what is said under it) stays across the top; the sections after it are dealt into two columns,
// in order, the first column taking the sections up to about half of what there is. It answers where the left column starts (`lead`) and where the right one starts (`cut`),
// or nothing if there are fewer than two sections, which stay one column.
export function splitPlan(isHeading: boolean[]): { lead: number; cut: number } | null {
  const lead = isHeading.indexOf(true);
  if (lead < 0) return null;
  const starts: number[] = [];
  isHeading.forEach((h, i) => { if (h) starts.push(i); });
  if (starts.length < 2) return null;
  const total = isHeading.length - lead;
  let cut = starts[1], best = Math.abs(total - 2 * (starts[1] - lead));
  for (const s of starts.slice(1)) {
    const d = Math.abs(total - 2 * (s - lead));
    if (d < best) { best = d; cut = s; }
  }
  return { lead, cut };
}
