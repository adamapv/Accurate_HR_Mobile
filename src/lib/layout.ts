// The layout rules for wide screens (rules in layout-core.ts): a style to give a view that should be a centred column, the side space for things placed by hand,
// and whether the screen is wide enough for a side bar and two panes.
import { useWindowDimensions, type ViewStyle } from 'react-native';
import { gutterFor, isWide, MAX_WIDTH, SIDEBAR_WIDTH } from './layout-core';

export { MAX_WIDTH, SIDEBAR_WIDTH };
export const column: ViewStyle = { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' };
export function useWide(): boolean { return isWide(useWindowDimensions().width); }
export function useGutter(): number { return gutterFor(useWindowDimensions().width); }
