// The one-column rule for wide screens (rules in layout-core.ts): a style to give a view that should be a centred column, and the side space for things placed by hand.
import { useWindowDimensions, type ViewStyle } from 'react-native';
import { gutterFor, MAX_WIDTH } from './layout-core';

export { MAX_WIDTH };
export const column: ViewStyle = { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' };
export function useGutter(): number { return gutterFor(useWindowDimensions().width); }
