import React, { useState, useEffect } from 'react';
import { View, StyleSheet, Alert, ScrollView, Platform, TouchableOpacity } from 'react-native';
import {
  Appbar, Surface, Text, TextInput, Button, Avatar, Chip, Switch,
  List, Divider, Portal, Modal, IconButton,
} from 'react-native-paper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import axios from 'axios';
import { API_BASE, PROFILE_URL, UNIVERSITY_URL } from '../config';
import { palette, spacing } from '../theme';

export default function ProfileScreen({ navigation }) {
  const [profile, setProfile] = useState({
    name: '', email: '', profileImage: '', role: '',
    reputationScore: 10, itemsReturnedCount: 0, badges: [],
    preferences: { notificationsEnabled: true, darkMode: true },
    activityHistory: [],
  });
  const [isEditing, setIsEditing] = useState(false);
  const [newName, setNewName] = useState('');
  const [universities, setUniversities] = useState([]);
  const [selectedUniversity, setSelectedUniversity] = useState(null);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [myItems, setMyItems] = useState([]);
  const [savedSearches, setSavedSearches] = useState([]);

  const showAlert = (title, msg) => {
    if (Platform.OS === 'web') window.alert(`${title}\n\n${msg}`);
    else Alert.alert(title, msg);
  };

  useEffect(() => {
    fetchProfile();
    const unsub = navigation.addListener('focus', fetchProfile);
    return unsub;
  }, [navigation]);

  const fetchProfile = async () => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      const headers = { Authorization: `Bearer ${token}` };
      const [res, univsRes, itemsRes, savedRes] = await Promise.all([
        axios.get(PROFILE_URL, { headers }),
        axios.get(UNIVERSITY_URL),
        axios.get(`${API_BASE}/items?mine=true`, { headers }).catch(() => ({ data: [] })),
        axios.get(`${API_BASE}/saved-searches`, { headers }).catch(() => ({ data: [] })),
      ]);
      setProfile(res.data);
      setNewName(res.data.name);
      setUniversities(univsRes.data || []);
      setMyItems(itemsRes.data || []);
      setSavedSearches(savedRes.data || []);
      if (res.data.universityId) {
        const matched = (univsRes.data || []).find(u => u._id === res.data.universityId);
        if (matched) setSelectedUniversity(matched);
      }
    } catch (err) {
      showAlert('Session Expired', 'Please sign in again.');
      navigation.replace('Login');
    }
  };

  const handleUpdateProfile = async () => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.put(
        PROFILE_URL,
        {
          name: newName,
          preferences: profile.preferences,
          profileImage: profile.profileImage,
          universityId: selectedUniversity ? selectedUniversity._id : null,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setProfile(res.data);
      setIsEditing(false);
      showAlert('Profile Updated', 'Your profile changes have been saved.');
    } catch (err) {
      showAlert('Error', 'Failed to update profile.');
    }
  };

  const handleDeleteSavedSearch = async (id) => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      await axios.delete(`${API_BASE}/saved-searches/${id}`, { headers: { Authorization: `Bearer ${token}` } });
      setSavedSearches(prev => prev.filter(s => s._id !== id));
    } catch (err) {}
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true, aspect: [1, 1], quality: 0.5,
    });
    if (!result.canceled && result.assets?.[0]) {
      setProfile({ ...profile, profileImage: result.assets[0].uri });
    }
  };

  const initials = profile.name
    ? profile.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
    : '?';

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction onPress={() => navigation.navigate('Home')} color={palette.text} />
        <Appbar.Content title="My Profile" titleStyle={{ color: palette.text, fontWeight: '700' }} />
        <Appbar.Action icon={isEditing ? 'close' : 'pencil-outline'} color={palette.primary} onPress={() => setIsEditing(!isEditing)} />
      </Appbar.Header>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.container}>
          {/* Avatar + Good-Samaritan Badges */}
          <View style={{ alignItems: 'center', marginBottom: spacing.md }}>
            <TouchableOpacity onPress={isEditing ? pickImage : null} activeOpacity={isEditing ? 0.7 : 1}>
              {profile.profileImage ? (
                <Avatar.Image size={92} source={{ uri: profile.profileImage }} />
              ) : (
                <Avatar.Text size={92} label={initials} style={{ backgroundColor: palette.primary }} color="#fff" />
              )}
            </TouchableOpacity>
            <Text variant="headlineSmall" style={{ color: palette.text, fontWeight: '800', marginTop: spacing.sm }}>
              {profile.name}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 6 }}>
              <Chip compact icon="shield-check" style={{ backgroundColor: palette.primarySoft }} textStyle={{ color: palette.primary, fontSize: 12 }}>
                {profile.role ? profile.role.charAt(0).toUpperCase() + profile.role.slice(1) : 'Student'}
              </Chip>
              {(profile.badges || []).map((b) => (
                <Chip key={b} compact icon="medal-outline" style={{ backgroundColor: palette.warningSoft }} textStyle={{ color: palette.warning, fontSize: 12, fontWeight: '700' }}>
                  {b}
                </Chip>
              ))}
            </View>
          </View>

          {/* Good-Samaritan Reputation Card */}
          <View style={styles.trustRow}>
            <Surface style={styles.trustCard} elevation={1}>
              <Text variant="headlineMedium" style={{ color: palette.secondary, fontWeight: '800' }}>{profile.reputationScore ?? 10}</Text>
              <Text variant="labelSmall" style={{ color: palette.textMuted }}>Trust Score</Text>
            </Surface>
            <Surface style={styles.trustCard} elevation={1}>
              <Text variant="headlineMedium" style={{ color: palette.success, fontWeight: '800' }}>{profile.itemsReturnedCount ?? 0}</Text>
              <Text variant="labelSmall" style={{ color: palette.textMuted }}>Items Returned</Text>
            </Surface>
          </View>

          {/* Account Info */}
          <Surface style={styles.card} elevation={2}>
            <Text variant="titleSmall" style={styles.sectionHeader}>Account Information</Text>
            <List.Item title="Email" description={profile.email} left={(p) => <List.Icon {...p} icon="email-outline" color={palette.primary} />} />
            <Divider />
            {isEditing ? (
              <View style={{ padding: spacing.md }}>
                <TextInput mode="outlined" label="Display Name" value={newName} onChangeText={setNewName} style={{ backgroundColor: palette.surfaceAlt, marginBottom: spacing.sm }} />
                <Button mode="outlined" icon="school-outline" onPress={() => setPickerVisible(true)}>
                  {selectedUniversity ? selectedUniversity.name : 'Select University...'}
                </Button>
              </View>
            ) : (
              <>
                <List.Item title="Display Name" description={profile.name} left={(p) => <List.Icon {...p} icon="account-outline" color={palette.primary} />} />
                <Divider />
                <List.Item title="University" description={selectedUniversity ? selectedUniversity.name : 'Not Selected'} left={(p) => <List.Icon {...p} icon="school-outline" color={palette.primary} />} />
              </>
            )}
            <Divider />
            <List.Item
              title="Notifications"
              description="Match, claim, QR & chat alerts"
              left={(p) => <List.Icon {...p} icon="bell-outline" color={palette.primary} />}
              right={() => (
                <Switch
                  value={profile.preferences?.notificationsEnabled !== false}
                  disabled={!isEditing}
                  onValueChange={(val) => setProfile({ ...profile, preferences: { ...profile.preferences, notificationsEnabled: val } })}
                  color={palette.primary}
                />
              )}
            />
          </Surface>

          {isEditing && (
            <Button mode="contained" icon="content-save-outline" onPress={handleUpdateProfile} contentStyle={{ height: 48 }} style={{ marginBottom: spacing.md, borderRadius: 12 }}>
              Save Changes
            </Button>
          )}

          {/* Super Admin Module Shortcut (Visible only to Super User / Admin) */}
          {(profile.role === 'superadmin' || profile.role === 'admin') && (
            <Surface style={[styles.card, { borderColor: palette.dangerSoft }]} elevation={2}>
              <List.Item
                title="Super Admin Module"
                description="Manage users, roles, claims, universities & audit logs"
                titleStyle={{ color: palette.danger, fontWeight: '800' }}
                left={(p) => <List.Icon {...p} icon="shield-crown-outline" color={palette.danger} />}
                right={(p) => <List.Icon {...p} icon="chevron-right" color={palette.danger} />}
                onPress={() => navigation.navigate('Admin')}
              />
            </Surface>
          )}

          {/* Saved Search Alerts */}
          <Surface style={styles.card} elevation={2}>
            <Text variant="titleSmall" style={styles.sectionHeader}>Saved Search Alerts ({savedSearches.length})</Text>
            {savedSearches.length === 0 ? (
              <Text variant="bodySmall" style={{ color: palette.textMuted, padding: spacing.md }}>
                No saved search alerts. Tap the bell icon on Smart Search to get alerted when matching items are posted.
              </Text>
            ) : (
              savedSearches.map((s, idx) => (
                <View key={s._id}>
                  {idx > 0 && <Divider />}
                  <List.Item
                    title={`"${s.keyword}"`}
                    description={`${s.category} • ${s.type ? s.type.toUpperCase() : 'ALL'}${s.crossUniversity ? ' • All Universities' : ''}`}
                    left={(p) => <List.Icon {...p} icon="bell-ring-outline" color={palette.warning} />}
                    right={() => <IconButton icon="delete-outline" iconColor={palette.danger} onPress={() => handleDeleteSavedSearch(s._id)} />}
                  />
                </View>
              ))
            )}
          </Surface>

          {/* My Reported Items */}
          <Surface style={styles.card} elevation={2}>
            <Text variant="titleSmall" style={styles.sectionHeader}>My Reported Items ({myItems.length})</Text>
            {myItems.length === 0 ? (
              <Text variant="bodySmall" style={{ color: palette.textMuted, padding: spacing.md }}>No reported items yet.</Text>
            ) : (
              myItems.map((it, idx) => (
                <View key={it._id}>
                  {idx > 0 && <Divider />}
                  <List.Item
                    title={it.title}
                    description={`${it.type.toUpperCase()} • ${(it.status || 'active').toUpperCase()} • ${it.location}`}
                    left={(p) => <List.Icon {...p} icon={it.type === 'lost' ? 'alert-circle-outline' : it.type === 'registered' ? 'qrcode' : 'check-circle-outline'} color={it.type === 'lost' ? palette.danger : palette.success} />}
                    right={(p) => <List.Icon {...p} icon="chevron-right" />}
                    onPress={() => navigation.navigate('ItemDetail', { itemId: it._id, item: it })}
                  />
                </View>
              ))
            )}
          </Surface>

          {/* Activity History */}
          <Surface style={styles.card} elevation={2}>
            <Text variant="titleSmall" style={styles.sectionHeader}>Activity History</Text>
            {profile.activityHistory?.length > 0 ? (
              profile.activityHistory.slice(0, 10).map((act, i) => (
                <View key={i}>
                  {i > 0 && <Divider />}
                  <List.Item
                    title={act.action}
                    description={new Date(act.date).toLocaleString()}
                    left={(p) => <List.Icon {...p} icon="history" color={palette.secondary} />}
                  />
                </View>
              ))
            ) : (
              <Text variant="bodySmall" style={{ color: palette.textMuted, padding: spacing.md }}>No recent activity.</Text>
            )}
          </Surface>
        </View>
      </ScrollView>

      <Portal>
        <Modal visible={pickerVisible} onDismiss={() => setPickerVisible(false)} contentContainerStyle={styles.modalBox}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text variant="titleMedium" style={{ color: palette.text, fontWeight: '700' }}>Select University</Text>
            <IconButton icon="close" size={20} onPress={() => setPickerVisible(false)} />
          </View>
          <Divider style={{ marginBottom: spacing.sm }} />
          {universities.map((u) => (
            <List.Item key={u._id} title={u.name} description={`@${u.domain} • ${u.city}`} onPress={() => { setSelectedUniversity(u); setPickerVisible(false); }} />
          ))}
        </Modal>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg, height: Platform.OS === 'web' ? '100vh' : '100%' },
  appbar: { backgroundColor: palette.surface, borderBottomWidth: 1, borderBottomColor: palette.border },
  scroll: { padding: spacing.md, paddingBottom: spacing.xl },
  container: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  trustRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  trustCard: { flex: 1, backgroundColor: palette.surface, borderRadius: 16, padding: spacing.md, alignItems: 'center', borderWidth: 1, borderColor: palette.border },
  card: { backgroundColor: palette.surface, borderRadius: 18, marginBottom: spacing.md, borderWidth: 1, borderColor: palette.border, overflow: 'hidden' },
  sectionHeader: { color: palette.text, fontWeight: '700', paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.xs },
  modalBox: {
    backgroundColor: palette.surface, margin: spacing.md, padding: spacing.lg,
    borderRadius: 20, maxWidth: 440, width: '92%', alignSelf: 'center', borderWidth: 1, borderColor: palette.border,
  },
});
