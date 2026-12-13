// The tab bar on a wide screen (an iPad on its side): a bar down the left that is a slim rail of icons, or opens out to say what each one is. The tabs, their icons and their
// badges are the ones the tab layout gives; this only draws them. No animation, so Calmer screen has nothing to stop.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/tabs';
import Ionicons from '@expo/vector-icons/Ionicons';
import { feel } from '@/lib/haptics';
import { SIDEBAR_OPEN, SIDEBAR_RAIL } from '@/lib/layout-core';
import { useTheme } from '@/theme';
import { Touch } from '@/ui';

export function SideBar({ state, descriptors, emitter, navigateToTab, background }: BottomTabBarProps & { background: string }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  return (
    <View accessibilityRole="tablist" style={[styles.bar, { width: open ? SIDEBAR_OPEN : SIDEBAR_RAIL, paddingTop: Math.max(insets.top, 12) + 8, paddingBottom: Math.max(insets.bottom, 12), backgroundColor: background, borderRightColor: t.line }]}>
      <Touch accessibilityRole="button" accessibilityLabel={open ? 'Collapse the menu' : 'Open the menu'} onPress={() => { feel.pick(); setOpen(o => !o); }} style={[styles.item, !open && styles.itemRail]}>
        <Ionicons name={open ? 'chevron-back-circle-outline' : 'menu-outline'} size={26} color={t.muted} />
        {open && <Text style={[styles.label, { color: t.muted }]}>Collapse</Text>}
      </Touch>
      <View style={{ height: 8 }} />
      {state.routes.map((route, i) => {
        const o = descriptors[route.key].options;
        const focused = state.index === i;
        const colour = focused ? t.accent2 : t.muted;
        const name = typeof o.title === 'string' ? o.title : route.name;
        const icon = o.tabBarIcon?.({ focused, color: colour, size: 24 });
        const badge = o.tabBarBadge;
        const go = () => {
          const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !e.defaultPrevented) navigateToTab(route.key);
        };
        return (
          <Touch key={route.key} accessibilityRole="tab" accessibilityLabel={o.tabBarAccessibilityLabel || name} accessibilityState={{ selected: focused }} onPress={go}
            style={[styles.item, !open && styles.itemRail, focused && { backgroundColor: 'rgba(84,104,255,0.20)' }]}>
            <View>
              {icon}
              {!!badge && !open && <View style={[styles.dot, { backgroundColor: t.danger }]} />}
            </View>
            {open && <Text numberOfLines={1} style={[styles.label, { color: colour, flex: 1 }]}>{name}</Text>}
            {open && !!badge && <View style={[styles.badge, { backgroundColor: t.danger }]}><Text style={styles.badgeText}>{String(badge)}</Text></View>}
          </Touch>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderRightWidth: StyleSheet.hairlineWidth, paddingHorizontal: 10, gap: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderRadius: 14, paddingHorizontal: 14 },
  itemRail: { justifyContent: 'center', paddingHorizontal: 0 },
  label: { fontSize: 16, fontWeight: '800' },
  dot: { position: 'absolute', top: -2, right: -4, width: 10, height: 10, borderRadius: 5 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
});
