import React from 'react';
import { View, StyleSheet, Image, TouchableOpacity } from 'react-native';
import { Text, Surface } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { palette, spacing, softShadow } from '../theme';

export function formatRelativeDate(dateString) {
  if (!dateString) return 'Recently';
  try {
    const d = new Date(dateString);
    const diffMs = Date.now() - d.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    if (diffHours < 1) return 'Just now';
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch {
    return 'Recently';
  }
}

export function getCategoryIconName(category = '') {
  const c = category.toLowerCase();
  if (c.includes('key')) return 'key-variant';
  if (c.includes('wallet') || c.includes('bag')) return 'wallet-outline';
  if (c.includes('electronic')) return 'cellphone';
  if (c.includes('id') || c.includes('document')) return 'card-account-details-outline';
  if (c.includes('cloth')) return 'tshirt-crew-outline';
  return 'shield-check-outline';
}

export default function ItemCard({ item, onPress, style }) {
  const photo = item.images && item.images.length > 0 ? item.images[0] : null;
  const isLost = item.type === 'lost';
  const locText = item.area && item.city
    ? `${item.area}, ${item.city}`
    : item.location || item.city || 'Campus';

  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={[styles.wrap, style]}>
      <Surface style={styles.card} elevation={1}>
        {/* Clean 4:3 Photo Container (LostAndFound M3 Style) */}
        <View style={styles.photoBox}>
          {photo ? (
            <Image source={{ uri: photo }} style={styles.photo} resizeMode="cover" />
          ) : (
            <View style={styles.photoFallback}>
              <MaterialCommunityIcons
                name={getCategoryIconName(item.category)}
                size={36}
                color={palette.textMuted}
              />
            </View>
          )}
        </View>

        {/* Card Content */}
        <View style={styles.body}>
          <View style={styles.titleRow}>
            <Text variant="titleSmall" style={styles.title} numberOfLines={1}>
              {item.title}
            </Text>
            <View style={[styles.typeDot, { backgroundColor: isLost ? palette.dangerSoft : palette.successSoft }]}>
              <Text style={[styles.typeDotText, { color: isLost ? palette.danger : palette.success }]}>
                {isLost ? 'LOST' : 'FOUND'}
              </Text>
            </View>
          </View>

          <View style={styles.locRow}>
            <MaterialCommunityIcons name="map-marker" size={13} color={palette.primary} />
            <Text variant="bodySmall" style={styles.locText} numberOfLines={1}>
              {locText}
            </Text>
          </View>

          {/* Tonal Metadata Pill */}
          <View style={styles.metaPill}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
              <MaterialCommunityIcons name={getCategoryIconName(item.category)} size={12} color={palette.primary} />
              <Text style={styles.catText} numberOfLines={1}> {item.category}</Text>
            </View>
            <Text style={styles.timeText}>{formatRelativeDate(item.date || item.createdAt)}</Text>
          </View>
        </View>
      </Surface>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '48.5%', marginBottom: spacing.sm + 4 },
  card: {
    backgroundColor: palette.surface,
    borderRadius: 22,
    overflow: 'hidden',
    ...softShadow,
    borderWidth: 1,
    borderColor: '#D8E0EB',
  },
  photoBox: {
    width: '100%',
    aspectRatio: 4 / 3,
    backgroundColor: palette.surfaceAlt,
  },
  photo: { width: '100%', height: '100%' },
  photoFallback: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  body: { padding: 10, gap: 5 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  title: { color: palette.text, fontWeight: '700', fontSize: 13, flex: 1 },
  typeDot: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8 },
  typeDotText: { fontSize: 9, fontWeight: '800' },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  locText: { color: palette.textMuted, fontSize: 11, flex: 1 },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: palette.bg,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginTop: 2,
  },
  catText: { color: palette.onPrimarySoft, fontSize: 10, fontWeight: '700', flexShrink: 1 },
  timeText: { color: palette.textMuted, fontSize: 10, fontWeight: '600', marginLeft: 4 },
});
