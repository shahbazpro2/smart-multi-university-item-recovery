import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Text, Badge } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { palette, softShadow } from '../theme';

// Material 3 Pill-Indicator Bottom Bar copied from LostAndFound/components/BottomNav.tsx
export default function BottomNav({ activeTab, navigation, unreadCount = 0, onOpenPost }) {
  const tabs = [
    { id: 'Home', label: 'Explore', icon: 'compass-outline', activeIcon: 'compass' },
    { id: 'Map', label: 'Map', icon: 'map-marker-radius-outline', activeIcon: 'map-marker-radius' },
    { id: 'Post', label: 'Post', isFab: true },
    { id: 'Matches', label: 'AI Hub', icon: 'auto-fix', activeIcon: 'auto-fix' },
    { id: 'Profile', label: 'Account', icon: 'account-circle-outline', activeIcon: 'account-circle' },
  ];

  return (
    <View style={styles.outer}>
      <View style={styles.bar}>
        {tabs.map((t) => {
          if (t.isFab) {
            return (
              <TouchableOpacity key="post" style={styles.tabBtn} onPress={onOpenPost} activeOpacity={0.85}>
                <View style={styles.fab}>
                  <MaterialCommunityIcons name="plus" size={22} color="#FFFFFF" />
                </View>
                <Text style={[styles.label, { color: palette.primary, fontWeight: '700' }]}>Post</Text>
              </TouchableOpacity>
            );
          }

          const isActive = activeTab === t.id;
          return (
            <TouchableOpacity
              key={t.id}
              style={styles.tabBtn}
              onPress={() => {
                if (activeTab !== t.id) navigation.navigate(t.id);
              }}
              activeOpacity={0.8}
            >
              <View style={[styles.pill, isActive && styles.pillActive]}>
                <MaterialCommunityIcons
                  name={isActive ? t.activeIcon : t.icon}
                  size={20}
                  color={isActive ? palette.onPrimarySoft : palette.textMuted}
                />
                {t.id === 'Matches' && unreadCount > 0 && (
                  <Badge size={15} style={styles.badge}>{unreadCount > 9 ? '9+' : unreadCount}</Badge>
                )}
              </View>
              <Text style={[styles.label, isActive && styles.labelActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderTopWidth: 1,
    borderTopColor: palette.border,
    paddingVertical: 10,
    paddingHorizontal: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 6,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  tabBtn: { alignItems: 'center', gap: 3, minWidth: 58 },
  pill: {
    width: 54,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  pillActive: { backgroundColor: palette.primarySoft },
  fab: {
    width: 48,
    height: 32,
    borderRadius: 14,
    backgroundColor: palette.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  label: { fontSize: 11, color: palette.textMuted, fontWeight: '500' },
  labelActive: { color: palette.text, fontWeight: '800' },
  badge: { position: 'absolute', top: -2, right: 6, backgroundColor: palette.primary },
});
