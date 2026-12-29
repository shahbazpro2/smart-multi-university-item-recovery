import React, { useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Platform,
} from 'react-native';
import {
  Appbar,
  Badge,
  Portal,
  Modal,
  Text,
  Avatar,
  Button,
  Divider,
  ActivityIndicator,
  IconButton,
} from 'react-native-paper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { API_BASE } from '../config';
import { palette, spacing, softShadow } from '../theme';

const iconForType = (type) => {
  switch (type) {
    case 'match':
      return { icon: 'auto-fix', color: palette.secondary, bg: palette.secondarySoft };
    case 'claim':
      return { icon: 'shield-check', color: palette.primary, bg: palette.primarySoft };
    case 'message':
      return { icon: 'message-lock-outline', color: palette.warning, bg: palette.warningSoft };
    case 'qr':
      return { icon: 'qrcode-scan', color: palette.success, bg: palette.successSoft };
    default:
      return { icon: 'bell-outline', color: palette.danger, bg: palette.dangerSoft };
  }
};

const formatShortTime = (dateStr) => {
  if (!dateStr) return '';
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
};

export default function NotificationBellMenu({
  navigation,
  unreadCount = 0,
  onUnreadCountChange,
}) {
  const [visible, setVisible] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      if (!token) return;
      const res = await axios.get(`${API_BASE}/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const list = res.data?.notifications || [];
      setNotifications(list);
      if (onUnreadCountChange) {
        onUnreadCountChange(res.data?.unreadCount ?? list.filter((n) => !n.isRead).length);
      }
    } catch (err) {
      console.log('Dropdown notifications error:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const openDropdown = () => {
    setVisible(true);
    loadNotifications();
  };

  const handlePressNotif = async (notif) => {
    setVisible(false);
    try {
      if (!notif.isRead) {
        const token = await AsyncStorage.getItem('userToken');
        await axios.put(
          `${API_BASE}/notifications/${notif._id}/read`,
          {},
          { headers: { Authorization: `Bearer ${token}` } }
        );
        setNotifications((prev) =>
          prev.map((n) => (n._id === notif._id ? { ...n, isRead: true } : n))
        );
        if (onUnreadCountChange) {
          onUnreadCountChange(Math.max(0, unreadCount - 1));
        }
      }
    } catch (err) {
      console.log('Mark notification read error:', err.message);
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
    } else {
      navigation.navigate('Notifications');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      await axios.put(
        `${API_BASE}/notifications/read-all`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      if (onUnreadCountChange) onUnreadCountChange(0);
    } catch (err) {
      console.log('Mark all read error:', err.message);
    }
  };

  const handleOpenFullView = () => {
    setVisible(false);
    navigation.navigate('Notifications');
  };

  const previewList = notifications.slice(0, 6);

  return (
    <View style={{ position: 'relative' }}>
      <Appbar.Action
        icon={unreadCount > 0 ? 'bell-ring-outline' : 'bell-outline'}
        color={unreadCount > 0 ? palette.primary : palette.text}
        onPress={openDropdown}
      />
      {unreadCount > 0 && (
        <Badge size={17} style={styles.badge}>
          {unreadCount > 9 ? '9+' : unreadCount}
        </Badge>
      )}

      <Portal>
        <Modal
          visible={visible}
          onDismiss={() => setVisible(false)}
          style={styles.modalBackdrop}
          contentContainerStyle={styles.dropdownCard}
        >
          {/* Dropdown Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Text variant="titleSmall" style={styles.headerTitle}>
                Notifications
              </Text>
              {unreadCount > 0 && (
                <View style={styles.unreadPill}>
                  <Text style={styles.unreadPillText}>{unreadCount} new</Text>
                </View>
              )}
            </View>
            <View style={styles.headerRight}>
              {unreadCount > 0 && (
                <Button
                  mode="text"
                  compact
                  onPress={handleMarkAllRead}
                  labelStyle={{ fontSize: 12, fontWeight: '700' }}
                >
                  Read all
                </Button>
              )}
              <IconButton
                icon="close"
                size={18}
                iconColor={palette.textMuted}
                onPress={() => setVisible(false)}
                style={{ margin: 0 }}
              />
            </View>
          </View>

          <Divider style={{ backgroundColor: palette.border }} />

          {/* Dropdown Body */}
          {loading && notifications.length === 0 ? (
            <View style={styles.centeredBox}>
              <ActivityIndicator size="small" color={palette.primary} />
              <Text variant="bodySmall" style={{ color: palette.textMuted, marginTop: 8 }}>
                Loading notifications...
              </Text>
            </View>
          ) : previewList.length === 0 ? (
            <View style={styles.centeredBox}>
              <Avatar.Icon
                size={44}
                icon="bell-check-outline"
                style={{ backgroundColor: palette.primarySoft }}
                color={palette.primary}
              />
              <Text variant="titleSmall" style={{ color: palette.text, fontWeight: '700', marginTop: 8 }}>
                All caught up
              </Text>
              <Text variant="bodySmall" style={{ color: palette.textMuted, textAlign: 'center', marginTop: 2 }}>
                No new notifications right now.
              </Text>
            </View>
          ) : (
            <ScrollView style={styles.listScroll} showsVerticalScrollIndicator={false}>
              {previewList.map((n, idx) => {
                const ic = iconForType(n.notificationType);
                return (
                  <React.Fragment key={n._id}>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() => handlePressNotif(n)}
                      style={[styles.notifRow, !n.isRead && styles.notifRowUnread]}
                    >
                      <Avatar.Icon
                        size={36}
                        icon={ic.icon}
                        style={{ backgroundColor: ic.bg, marginTop: 2 }}
                        color={ic.color}
                      />
                      <View style={styles.notifContent}>
                        <View style={styles.notifTopLine}>
                          <Text
                            variant="labelLarge"
                            style={[styles.notifTitle, !n.isRead && { fontWeight: '800' }]}
                            numberOfLines={1}
                          >
                            {n.title}
                          </Text>
                          {!n.isRead && <View style={styles.unreadDot} />}
                        </View>
                        <Text variant="bodySmall" style={styles.notifMsg} numberOfLines={2}>
                          {n.message}
                        </Text>
                        <Text variant="labelSmall" style={styles.notifTime}>
                          {formatShortTime(n.createdAt)}
                        </Text>
                      </View>
                    </TouchableOpacity>
                    {idx < previewList.length - 1 && (
                      <Divider style={{ backgroundColor: 'rgba(15, 23, 42, 0.06)' }} />
                    )}
                  </React.Fragment>
                );
              })}
            </ScrollView>
          )}

          <Divider style={{ backgroundColor: palette.border }} />

          {/* Full View Footer */}
          <View style={styles.footer}>
            <Button
              mode="contained-tonal"
              icon="open-in-new"
              onPress={handleOpenFullView}
              style={styles.fullViewBtn}
              contentStyle={{ flexDirection: 'row-reverse', height: 40 }}
              labelStyle={{ fontWeight: '700', fontSize: 13 }}
            >
              Full View ({notifications.length})
            </Button>
          </View>
        </Modal>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: palette.danger,
  },
  modalBackdrop: {
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    paddingTop: Platform.OS === 'web' ? 60 : 88,
    paddingHorizontal: 12,
  },
  dropdownCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: palette.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D8E0EB',
    overflow: 'hidden',
    ...softShadow,
    elevation: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    paddingVertical: 10,
    backgroundColor: palette.surface,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    color: palette.text,
    fontWeight: '800',
    fontSize: 15,
  },
  unreadPill: {
    backgroundColor: palette.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  unreadPillText: {
    color: palette.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  listScroll: {
    maxHeight: 340,
  },
  notifRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
    backgroundColor: palette.surface,
  },
  notifRowUnread: {
    backgroundColor: '#EEF4FF',
  },
  notifContent: {
    flex: 1,
    marginLeft: 10,
  },
  notifTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  notifTitle: {
    color: palette.text,
    fontWeight: '700',
    flex: 1,
    fontSize: 13,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.primary,
  },
  notifMsg: {
    color: palette.textMuted,
    marginTop: 2,
    lineHeight: 17,
    fontSize: 12,
  },
  notifTime: {
    color: '#64748B',
    marginTop: 4,
    fontSize: 11,
  },
  centeredBox: {
    paddingVertical: 32,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    padding: spacing.sm,
    backgroundColor: palette.surfaceAlt,
  },
  fullViewBtn: {
    borderRadius: 12,
  },
});
