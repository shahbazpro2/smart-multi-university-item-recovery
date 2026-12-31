import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, Alert, Platform } from 'react-native';
import {
  Appbar, Surface, Text, Chip, Badge, Searchbar, Button, Portal, Modal, ActivityIndicator,
} from 'react-native-paper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { API_BASE } from '../config';
import { palette, spacing, softShadow } from '../theme';
import ItemCard from '../components/ItemCard';
import BottomNav from '../components/BottomNav';
import NotificationBellMenu from '../components/NotificationBellMenu';
import AppDialog from '../components/AppDialog';
import { DEFAULT_CATEGORY_NAMES, fetchActiveCategoryNames } from '../services/categories';

export default function HomeScreen({ navigation }) {
  const [user, setUser] = useState(null);
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState(['All', ...DEFAULT_CATEGORY_NAMES]);
  const [stats, setStats] = useState({ lost: 0, found: 0, recovered: 0 });
  const [unreadCount, setUnreadCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [showAllCampuses, setShowAllCampuses] = useState(false);
  const [loading, setLoading] = useState(true);
  const [postModal, setPostModal] = useState(false);
  const [logoutDialog, setLogoutDialog] = useState(false);
  const [expiredDialog, setExpiredDialog] = useState(false);

  const handleSessionExpired = async () => {
    await AsyncStorage.multiRemove(['userToken', 'userData']);
    setExpiredDialog(true);
  };

  const loadFeed = async () => {
    setLoading(true);
    try {
      const data = await AsyncStorage.getItem('userData');
      const token = await AsyncStorage.getItem('userToken');
      if (data) setUser(JSON.parse(data));
      if (!token) return;

      const headers = { Authorization: `Bearer ${token}` };
      try {
        const res = await axios.get(`${API_BASE}/profile`, { headers });
        setUser(res.data);
        await AsyncStorage.setItem('userData', JSON.stringify(res.data));
      } catch (err) {
        if (err.response && (err.response.status === 401 || err.response.status === 403)) {
          await handleSessionExpired();
          return;
        }
      }

      let q = `?crossUniversity=${showAllCampuses}&includeRecovered=false&`;
      if (searchQuery.trim()) q += `query=${encodeURIComponent(searchQuery.trim())}&`;
      if (selectedCategory !== 'All') q += `category=${encodeURIComponent(selectedCategory)}&`;

      const [itemsRes, allStatsRes, notifRes, catNames] = await Promise.all([
        axios.get(`${API_BASE}/items${q}`, { headers }),
        axios.get(`${API_BASE}/items?crossUniversity=${showAllCampuses}&includeRecovered=true`, { headers }),
        axios.get(`${API_BASE}/notifications`, { headers }).catch(() => ({ data: { unreadCount: 0 } })),
        fetchActiveCategoryNames({ includeAll: true }),
      ]);
      setCategories(catNames);

      setItems(itemsRes.data || []);
      const allList = allStatsRes.data || [];
      setStats({
        lost: allList.filter(i => i.type === 'lost' && i.status !== 'recovered' && i.status !== 'resolved').length,
        found: allList.filter(i => i.type === 'found' && i.status !== 'recovered' && i.status !== 'resolved').length,
        recovered: allList.filter(i => i.status === 'recovered' || i.status === 'resolved').length,
      });
      setUnreadCount(notifRes.data?.unreadCount || 0);
    } catch (e) {
      console.log('Load feed error:', e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadFeed(); }, [selectedCategory, showAllCampuses]);
  useEffect(() => {
    const unsub = navigation.addListener('focus', loadFeed);
    return unsub;
  }, [navigation, selectedCategory, showAllCampuses]);

  const logout = () => setLogoutDialog(true);

  const confirmLogout = async () => {
    setLogoutDialog(false);
    await AsyncStorage.multiRemove(['userToken', 'userData']);
    navigation.replace('Login');
  };

  const quickTools = [
    { id: 'Search', label: 'Filters & Visual', icon: 'tune-variant', color: palette.primary, bg: palette.primarySoft },
    { id: 'QRCode', label: 'QR Tracking', icon: 'qrcode-scan', color: palette.warning, bg: palette.warningSoft },
    { id: 'ClaimVerification', label: 'Claims & PIN', icon: 'shield-check-outline', color: palette.success, bg: palette.successSoft },
    { id: 'Chat', label: 'Anon Chat', icon: 'message-lock-outline', color: palette.primary, bg: palette.primarySoft },
  ];
  if (user?.role === 'superadmin' || user?.role === 'admin') {
    quickTools.unshift({ id: 'Admin', label: 'Super Admin', icon: 'shield-crown-outline', color: palette.danger, bg: palette.dangerSoft });
  }

  return (
    <View style={styles.root}>
      {/* Google Material 3 Light Top Appbar */}
      <Appbar.Header style={styles.appbar}>
        <Appbar.Content
          title="SMUIRS Recovery"
          subtitle={
            user?.accountType === 'public'
              ? 'Public & Multi-Campus Network'
              : `${user?.name?.split(' ')[0] || 'Student'} • ${showAllCampuses ? 'All Campuses' : 'My University'}`
          }
          titleStyle={{ color: palette.text, fontWeight: '800', fontSize: 19 }}
          subtitleStyle={{ color: palette.textMuted, fontSize: 11 }}
        />
        <NotificationBellMenu
          navigation={navigation}
          unreadCount={unreadCount}
          onUnreadCountChange={setUnreadCount}
        />
        <Appbar.Action icon="logout" color={palette.danger} onPress={logout} />
      </Appbar.Header>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.container}>
          {/* Search Bar (LostAndFound Style) */}
          <Searchbar
            placeholder="Search lost or found items..."
            value={searchQuery}
            onChangeText={setSearchQuery}
            onSubmitEditing={loadFeed}
            onIconPress={loadFeed}
            style={styles.searchbar}
            inputStyle={{ color: palette.text, fontSize: 14 }}
          />

          {/* Compact Stats Strip */}
          <View style={styles.statsRow}>
            {[
              { num: stats.lost, label: 'Lost', color: palette.danger, bg: palette.dangerSoft },
              { num: stats.found, label: 'Found', color: palette.success, bg: palette.successSoft },
              { num: stats.recovered, label: 'Recovered', color: palette.primary, bg: palette.primarySoft },
            ].map((s) => (
              <Surface key={s.label} style={styles.statPill} elevation={1}>
                <Text variant="titleLarge" style={{ color: s.color, fontWeight: '800' }}>{s.num}</Text>
                <Text variant="labelSmall" style={{ color: palette.textMuted }}>{s.label}</Text>
              </Surface>
            ))}
          </View>

          {/* Smart Tools Horizontal Strip */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.sm }} contentContainerStyle={{ gap: 8 }}>
            {quickTools.map((t) => (
              <Chip
                key={t.id}
                icon={t.icon}
                onPress={() => navigation.navigate(t.id)}
                style={{
                  backgroundColor: t.bg,
                  borderWidth: 1,
                  borderColor: 'rgba(15, 23, 42, 0.08)',
                }}
                textStyle={{ color: t.color, fontWeight: '700', fontSize: 12 }}
              >
                {t.label}
              </Chip>
            ))}
          </ScrollView>

          {/* Category + Scope Chips */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }} contentContainerStyle={{ gap: 6 }}>
            <Chip
              compact
              icon={showAllCampuses ? 'earth' : 'school-outline'}
              selected={showAllCampuses}
              selectedColor={palette.primary}
              onPress={() => setShowAllCampuses(!showAllCampuses)}
              style={{
                backgroundColor: showAllCampuses ? palette.primarySoft : palette.surface,
                borderWidth: 1,
                borderColor: showAllCampuses ? palette.primary : '#D8E0EB',
              }}
              textStyle={{ color: showAllCampuses ? palette.onPrimarySoft : palette.textMuted, fontWeight: showAllCampuses ? '700' : '500' }}
            >
              {showAllCampuses ? 'All Campuses' : 'My Campus'}
            </Chip>
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <Chip
                  key={cat}
                  compact
                  selected={active}
                  selectedColor={palette.primary}
                  onPress={() => setSelectedCategory(cat)}
                  style={{
                    backgroundColor: active ? palette.primarySoft : palette.surface,
                    borderWidth: 1,
                    borderColor: active ? palette.primary : '#D8E0EB',
                  }}
                  textStyle={{ color: active ? palette.onPrimarySoft : palette.textMuted, fontWeight: active ? '700' : '500' }}
                >
                  {cat}
                </Chip>
              );
            })}
          </ScrollView>

          {/* 2-Column Photo-First Item Grid (Copied from LostAndFound!) */}
          <View style={styles.feedHeader}>
            <Text variant="titleMedium" style={{ color: palette.text, fontWeight: '800' }}>
              Recent Items ({items.length})
            </Text>
            <Button mode="text" compact onPress={() => navigation.navigate('Search')}>
              Advanced Filters
            </Button>
          </View>

          {loading ? (
            <ActivityIndicator size="large" color={palette.primary} style={{ marginTop: 40 }} />
          ) : items.length === 0 ? (
            <Surface style={styles.emptyCard} elevation={1}>
              <Text variant="titleSmall" style={{ color: palette.text, fontWeight: '700' }}>No active items here yet</Text>
              <Text variant="bodySmall" style={{ color: palette.textMuted, textAlign: 'center', marginTop: 4 }}>
                Tap "Post" below to report a lost or found item, or switch to "All Campuses".
              </Text>
            </Surface>
          ) : (
            <View style={styles.grid}>
              {items.map((item) => (
                <ItemCard
                  key={item._id}
                  item={item}
                  onPress={() => navigation.navigate('ItemDetail', { itemId: item._id, item })}
                />
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Google Material 3 Bottom Navigation Bar */}
      <BottomNav activeTab="Home" navigation={navigation} unreadCount={unreadCount} onOpenPost={() => setPostModal(true)} />

      {/* Center Post Action Sheet */}
      <Portal>
        <Modal visible={postModal} onDismiss={() => setPostModal(false)} contentContainerStyle={styles.modalBox}>
          <Text variant="titleMedium" style={{ color: palette.text, fontWeight: '800', marginBottom: 4 }}>
            Post Lost or Found Item
          </Text>
          <Text variant="bodySmall" style={{ color: palette.textMuted, marginBottom: spacing.md }}>
            AI matching and custom verification questions will automatically help connect the authentic owner & finder.
          </Text>
          <Button
            mode="contained"
            icon="alert-circle-outline"
            buttonColor={palette.danger}
            contentStyle={{ height: 46 }}
            onPress={() => { setPostModal(false); navigation.navigate('ReportItem', { type: 'lost' }); }}
            style={{ marginBottom: spacing.sm, borderRadius: 12 }}
          >
            Report Lost Item
          </Button>
          <Button
            mode="contained"
            icon="check-circle-outline"
            buttonColor={palette.success}
            contentStyle={{ height: 46 }}
            onPress={() => { setPostModal(false); navigation.navigate('ReportItem', { type: 'found' }); }}
            style={{ borderRadius: 12 }}
          >
            Report Found Item
          </Button>
        </Modal>
      </Portal>

      <AppDialog
        visible={logoutDialog}
        tone="warning"
        title="Sign Out?"
        message="You will be returned to the login screen. Your remembered password (if enabled) stays safely cached."
        confirmLabel="Sign Out"
        cancelLabel="Stay"
        onConfirm={confirmLogout}
        onDismiss={() => setLogoutDialog(false)}
      />

      <AppDialog
        visible={expiredDialog}
        tone="danger"
        title="Session Expired"
        message="Your login session has expired. Please sign in again to continue."
        confirmLabel="Go to Login"
        onConfirm={() => { setExpiredDialog(false); navigation.replace('Login'); }}
        onDismiss={() => { setExpiredDialog(false); navigation.replace('Login'); }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg, height: Platform.OS === 'web' ? '100vh' : '100%' },
  appbar: {
    backgroundColor: palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  badge: { position: 'absolute', top: 6, right: 6, backgroundColor: palette.danger },
  scroll: { padding: spacing.md, paddingBottom: spacing.lg },
  container: { width: '100%', maxWidth: 680, alignSelf: 'center' },
  searchbar: {
    backgroundColor: palette.surface, borderRadius: 28, marginBottom: spacing.md,
    ...softShadow,
    borderWidth: 1, borderColor: '#D8E0EB',
  },
  statsRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  statPill: {
    flex: 1, backgroundColor: palette.surface, borderRadius: 20, paddingVertical: 12,
    alignItems: 'center', ...softShadow,
    borderWidth: 1, borderColor: '#D8E0EB',
  },
  feedHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  emptyCard: {
    backgroundColor: palette.surface, borderRadius: 22, padding: spacing.lg,
    alignItems: 'center', ...softShadow,
    borderWidth: 1, borderColor: '#D8E0EB',
  },
  modalBox: {
    backgroundColor: palette.surface, margin: spacing.lg, padding: spacing.lg,
    borderRadius: 24, maxWidth: 380, width: '90%', alignSelf: 'center',
  },
});
