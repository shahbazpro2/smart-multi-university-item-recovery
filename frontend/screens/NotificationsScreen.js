import React, { useState, useEffect } from 'react';
import { View, StyleSheet, FlatList, Platform, ScrollView } from 'react-native';
import {
  Appbar, Card, Text, Avatar, ActivityIndicator, Button, IconButton, Badge, Chip,
} from 'react-native-paper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { API_BASE } from '../config';
import { palette, spacing } from '../theme';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'match', label: 'Matches' },
  { id: 'claim', label: 'Claims' },
  { id: 'message', label: 'Messages' },
  { id: 'qr', label: 'QR Scans' },
];

export default function NotificationsScreen({ navigation }) {
  const [notifications, setNotifications] = useState([]);
  const [filterType, setFilterType] = useState('all');
  const [loading, setLoading] = useState(true);

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.get(`${API_BASE}/notifications`, { headers: { Authorization: `Bearer ${token}` } });
      setNotifications(res.data.notifications || []);
    } catch (err) {
      console.log('Fetch notifications error:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchNotifications(); }, []);

  const markAsRead = async (notif) => {
    try {
      if (!notif.isRead) {
        const token = await AsyncStorage.getItem('userToken');
        await axios.put(`${API_BASE}/notifications/${notif._id}/read`, {}, { headers: { Authorization: `Bearer ${token}` } });
        setNotifications(prev => prev.map(n => (n._id === notif._id ? { ...n, isRead: true } : n)));
      }
      if (notif.notificationType === 'match') {
        if (notif.relatedEntityType === 'item' && notif.relatedEntityId) {
          navigation.navigate('ItemDetail', { itemId: notif.relatedEntityId });
        } else {
          navigation.navigate('Matches');
        }
      } else if (notif.notificationType === 'claim') {
        navigation.navigate('ClaimVerification');
      } else if (notif.notificationType === 'message') {
        navigation.navigate('Chat', { conversationId: notif.relatedEntityId });
      } else if (notif.notificationType === 'qr' && notif.relatedEntityId) {
        navigation.navigate('ItemDetail', { itemId: notif.relatedEntityId });
      }
    } catch (err) {
      console.log('Mark read error:', err.message);
    }
  };

  const markAllRead = async () => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      await axios.put(`${API_BASE}/notifications/read-all`, {}, { headers: { Authorization: `Bearer ${token}` } });
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    } catch (err) {}
  };

  const iconForType = (type) => {
    switch (type) {
      case 'match': return { icon: 'auto-fix', color: palette.secondary, bg: palette.secondarySoft };
      case 'claim': return { icon: 'shield-check', color: palette.primary, bg: palette.primarySoft };
      case 'message': return { icon: 'message-lock-outline', color: palette.warning, bg: palette.warningSoft };
      case 'qr': return { icon: 'qrcode-scan', color: palette.success, bg: palette.successSoft };
      default: return { icon: 'bell-outline', color: palette.danger, bg: palette.dangerSoft };
    }
  };

  const filtered = filterType === 'all' ? notifications : notifications.filter(n => n.notificationType === filterType);

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction onPress={() => navigation.goBack()} color={palette.text} />
        <Appbar.Content title="Notifications" titleStyle={{ color: palette.text, fontWeight: '700' }} />
        <Button mode="text" compact onPress={markAllRead}>Read All</Button>
      </Appbar.Header>

      <View style={styles.filterBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: spacing.md }}>
          {FILTERS.map((f) => {
            const active = filterType === f.id;
            return (
              <Chip
                key={f.id}
                compact
                selected={active}
                selectedColor={palette.primary}
                onPress={() => setFilterType(f.id)}
                style={{
                  backgroundColor: active ? palette.primarySoft : palette.surface,
                  borderWidth: 1,
                  borderColor: active ? palette.primary : palette.border,
                }}
                textStyle={{ color: active ? palette.onPrimarySoft : palette.textMuted, fontWeight: active ? '700' : '500' }}
              >
                {f.label}
              </Chip>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={palette.primary} style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(n) => n._id}
          contentContainerStyle={styles.list}
          renderItem={({ item: n }) => {
            const ic = iconForType(n.notificationType);
            return (
              <Card style={[styles.card, !n.isRead && styles.cardUnread]} mode="elevated" onPress={() => markAsRead(n)}>
                <Card.Content style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                  <Avatar.Icon size={42} icon={ic.icon} style={{ backgroundColor: ic.bg }} color={ic.color} />
                  <View style={{ flex: 1, marginLeft: spacing.md }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text variant="titleSmall" style={{ color: palette.text, fontWeight: '700', flex: 1 }}>{n.title}</Text>
                      {!n.isRead && <Badge size={10} style={{ backgroundColor: palette.danger }} />}
                    </View>
                    <Text variant="bodySmall" style={{ color: palette.textMuted, marginTop: 4, lineHeight: 19 }}>{n.message}</Text>
                    <Text variant="labelSmall" style={{ color: '#64748B', marginTop: 6 }}>{new Date(n.createdAt).toLocaleString()}</Text>
                  </View>
                </Card.Content>
              </Card>
            );
          }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <IconButton icon="bell-check-outline" size={48} iconColor={palette.primary} />
              <Text variant="titleMedium" style={{ color: palette.text }}>All Caught Up</Text>
              <Text variant="bodySmall" style={{ color: palette.textMuted, textAlign: 'center', marginTop: 4 }}>
                No notifications in this category yet.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg, height: Platform.OS === 'web' ? '100vh' : '100%' },
  appbar: { backgroundColor: palette.surface, borderBottomWidth: 1, borderBottomColor: palette.border },
  filterBar: { paddingVertical: spacing.sm, maxWidth: 680, width: '100%', alignSelf: 'center' },
  list: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl, maxWidth: 680, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: palette.surface, borderRadius: 16, marginBottom: spacing.sm, borderWidth: 1, borderColor: palette.border },
  cardUnread: { borderColor: palette.primary, backgroundColor: '#EAF1FF' },
  empty: { alignItems: 'center', marginTop: 64, paddingHorizontal: spacing.lg },
});
