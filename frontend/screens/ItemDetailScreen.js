import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, Image, Alert, Platform } from 'react-native';
import {
  Appbar, Surface, Text, Chip, Button, Divider, List, ActivityIndicator, IconButton,
} from 'react-native-paper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { API_BASE } from '../config';
import { palette, spacing } from '../theme';
import AppDialog from '../components/AppDialog';

export default function ItemDetailScreen({ route, navigation }) {
  const { itemId, item: initialItem } = route.params || {};
  const [item, setItem] = useState(initialItem || null);
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(!initialItem);
  const [actionLoading, setActionLoading] = useState(false);
  const [dialog, setDialog] = useState({ visible: false, tone: 'info', title: '', message: '', confirmLabel: 'OK', cancelLabel: null, onConfirm: null });
  const closeDialog = () => setDialog((d) => ({ ...d, visible: false }));

  const showAlert = (title, msg, tone) => {
    const inferredTone =
      tone ||
      (/error|fail/i.test(title) ? 'danger' : /recovered|complete|success|generated/i.test(title) ? 'success' : 'info');
    setDialog({ visible: true, tone: inferredTone, title, message: msg, confirmLabel: 'OK', cancelLabel: null, onConfirm: closeDialog });
  };

  const loadItem = async () => {
    try {
      const userStr = await AsyncStorage.getItem('userData');
      if (userStr) setCurrentUser(JSON.parse(userStr));
      const token = await AsyncStorage.getItem('userToken');
      const idToFetch = itemId || initialItem?._id;
      if (idToFetch && token) {
        const res = await axios.get(`${API_BASE}/items/${idToFetch}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setItem(res.data);
      }
    } catch (err) {
      console.log('Load item error:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadItem();
    const unsub = navigation.addListener('focus', loadItem);
    return unsub;
  }, [itemId, navigation]);

  const ownerId = item?.user?._id || item?.user;
  const myId = currentUser?._id || currentUser?.id;
  const isOwner = ownerId && myId && String(ownerId) === String(myId);
  const isAdmin = currentUser?.role === 'admin' || currentUser?.role === 'superadmin';
  const isRecovered = item?.status === 'recovered' || item?.status === 'resolved';

  const handleMarkRecovered = async () => {
    setActionLoading(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.put(`${API_BASE}/items/${item._id}`, { status: 'recovered' }, { headers: { Authorization: `Bearer ${token}` } });
      setItem({ ...item, status: res.data.item.status });
      showAlert('Item Recovered', 'This item has been marked as recovered.');
    } catch (err) {
      showAlert('Error', 'Failed to update status.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRunAIMatch = async () => {
    setActionLoading(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.post(`${API_BASE}/matches/run/${item._id}`, {}, { headers: { Authorization: `Bearer ${token}` } });
      showAlert('AI Matching Complete', res.data.message);
      if (res.data.matchCount > 0) navigation.navigate('Matches');
    } catch (err) {
      showAlert('Error', 'Failed to run AI matching.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleGenerateQR = async () => {
    setActionLoading(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      await axios.post(`${API_BASE}/qr/generate/${item._id}`, {}, { headers: { Authorization: `Bearer ${token}` } });
      navigation.navigate('QRCode', { initialTab: 'my' });
    } catch (err) {
      showAlert('Error', 'Failed to generate QR code.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = () => {
    setDialog({
      visible: true,
      tone: 'danger',
      title: 'Delete Item Report?',
      message: `Are you sure you want to permanently delete "${item?.title || 'this item'}"? This action cannot be undone.`,
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      onConfirm: async () => {
        closeDialog();
        setActionLoading(true);
        try {
          const token = await AsyncStorage.getItem('userToken');
          await axios.delete(`${API_BASE}/items/${item._id}`, { headers: { Authorization: `Bearer ${token}` } });
          navigation.goBack();
        } catch (err) {
          showAlert('Error', 'Failed to delete item.', 'danger');
        } finally {
          setActionLoading(false);
        }
      },
    });
  };

  if (loading || !item) {
    return (
      <View style={[styles.root, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction onPress={() => navigation.goBack()} color={palette.text} />
        <Appbar.Content title="Item Details" titleStyle={{ color: palette.text, fontWeight: '700' }} />
        {(isOwner || isAdmin) && (
          <Appbar.Action icon="pencil-outline" color={palette.primary} onPress={() => navigation.navigate('ReportItem', { editItem: item })} />
        )}
      </Appbar.Header>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.container}>
          {/* Multi-photo horizontal gallery */}
          {item.images?.length > 0 ? (
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
              {item.images.map((uri, idx) => (
                <Image key={idx} source={{ uri }} style={[styles.hero, { width: 340, marginRight: item.images.length > 1 ? 10 : 0 }]} />
              ))}
            </ScrollView>
          ) : (
            <Surface style={[styles.hero, styles.heroEmpty]} elevation={1}>
              <IconButton icon="image-outline" size={44} iconColor={palette.textMuted} />
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>No photo attached (Text matching enabled)</Text>
            </Surface>
          )}

          <View style={styles.chipsRow}>
            <Chip compact style={{ backgroundColor: item.type === 'lost' ? palette.dangerSoft : palette.successSoft }}
              textStyle={{ color: item.type === 'lost' ? palette.danger : palette.success, fontWeight: '700' }}>
              {item.type.toUpperCase()}
            </Chip>
            <Chip compact style={{ backgroundColor: isRecovered ? palette.successSoft : palette.primarySoft }}
              textStyle={{ color: isRecovered ? palette.success : palette.primary, fontWeight: '700' }}>
              {(item.status || 'active').toUpperCase()}
            </Chip>
            {item.urgent && (
              <Chip compact icon="alert" style={{ backgroundColor: palette.warningSoft }} textStyle={{ color: palette.warning, fontWeight: '700' }}>
                URGENT
              </Chip>
            )}
            {item.hasPrivateDetails && (
              <Chip compact icon="shield-lock-outline" style={{ backgroundColor: palette.secondarySoft }} textStyle={{ color: palette.secondary, fontSize: 11 }}>
                Anti-Fraud Protected
              </Chip>
            )}
            {item.customQuestionsCount > 0 && (
              <Chip compact icon="help-circle-outline" style={{ backgroundColor: palette.primarySoft }} textStyle={{ color: palette.primary, fontSize: 11, fontWeight: '700' }}>
                {item.customQuestionsCount} Custom AI Question{item.customQuestionsCount > 1 ? 's' : ''}
              </Chip>
            )}
            {item.qrCodeId && (
              <Chip compact icon="qrcode" style={{ backgroundColor: palette.warningSoft }} textStyle={{ color: palette.warning, fontWeight: '700' }}>
                {item.qrCodeId}
              </Chip>
            )}
          </View>

          <Text variant="headlineSmall" style={{ color: palette.text, fontWeight: '800', marginBottom: spacing.md }}>
            {item.title}
          </Text>

          <Surface style={styles.card} elevation={2}>
            <List.Item title="Category" description={item.category} left={(p) => <List.Icon {...p} icon="tag-outline" color={palette.primary} />} />
            <Divider />
            <List.Item title="Location" description={item.location} left={(p) => <List.Icon {...p} icon="map-marker-outline" color={palette.primary} />} />
            <Divider />
            <List.Item title="Date" description={new Date(item.date).toLocaleDateString()} left={(p) => <List.Icon {...p} icon="calendar-outline" color={palette.primary} />} />
            {item.universityId?.name && (
              <>
                <Divider />
                <List.Item title="Campus" description={item.universityId.name} left={(p) => <List.Icon {...p} icon="school-outline" color={palette.primary} />} />
              </>
            )}
            <Divider />
            <View style={{ padding: spacing.md }}>
              <Text variant="labelMedium" style={{ color: palette.textMuted, marginBottom: 4 }}>Description</Text>
              <Text variant="bodyMedium" style={{ color: palette.text, lineHeight: 22 }}>{item.description}</Text>
            </View>
            {isOwner && item.privateDetails ? (
              <>
                <Divider />
                <View style={{ padding: spacing.md, backgroundColor: palette.secondarySoft }}>
                  <Text variant="labelSmall" style={{ color: palette.secondary, fontWeight: '700' }}>PRIVATE VERIFICATION DETAILS (ONLY YOU SEE THIS)</Text>
                  <Text variant="bodySmall" style={{ color: palette.text, marginTop: 4 }}>{item.privateDetails}</Text>
                </View>
              </>
            ) : null}
          </Surface>

          <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
            {!isOwner && !isRecovered && (item.type === 'found' || item.customQuestionsCount > 0) && (
              <Button mode="contained" icon="shield-check-outline" buttonColor={palette.secondary} textColor="#FFFFFF" contentStyle={{ height: 48 }}
                onPress={() => navigation.navigate('ClaimVerification', { itemId: item._id, item })}>
                {item.type === 'lost' ? 'I Found This — Answer AI Questions' : 'Submit Ownership Claim (AI Verify)'}
              </Button>
            )}

            {!isOwner && !isRecovered && (
              <>
                <Button
                  mode="contained"
                  icon={item.requiresVerificationForChat && !item.canChat ? 'lock-outline' : 'message-lock-outline'}
                  disabled={Boolean(item.requiresVerificationForChat && !item.canChat)}
                  contentStyle={{ height: 48 }}
                  onPress={() => navigation.navigate('Chat', { receiverId: ownerId, itemId: item._id, itemTitle: item.title })}
                >
                  {item.requiresVerificationForChat && !item.canChat
                    ? 'Chat Locked — Answer Questions First'
                    : 'Message Anonymously'}
                </Button>
                {item.requiresVerificationForChat && !item.canChat && (
                  <Text variant="bodySmall" style={{ color: palette.textMuted, textAlign: 'center' }}>
                    {item.userClaimStatus === 'under_review'
                      ? 'Your answers are under review. Chat unlocks once approved.'
                      : item.userClaimStatus === 'rejected'
                      ? 'Verification did not pass — chat remains locked.'
                      : 'Answer the ownership verification questions above to unlock Anonymous Chat.'}
                  </Text>
                )}
              </>
            )}

            {(isOwner || isAdmin) && (
              <>
                <Button
                  mode="contained"
                  icon="account-check-outline"
                  buttonColor={palette.secondary}
                  textColor="#FFFFFF"
                  contentStyle={{ height: 48 }}
                  onPress={() => navigation.navigate('ClaimVerification', { compareItemId: item._id, item })}
                >
                  Compare Answers (AI Ranked)
                </Button>
                <Button mode="contained" icon="qrcode" loading={actionLoading} contentStyle={{ height: 48 }} onPress={handleGenerateQR}>
                  {item.qrCodeId ? 'View QR Tracking Tag' : 'Generate QR Tracking Tag'}
                </Button>
                <Button mode="outlined" icon="auto-fix" loading={actionLoading} onPress={handleRunAIMatch}>
                  Run AI Image & Text Matching
                </Button>
                {!isRecovered && (
                  <Button mode="outlined" icon="check-all" textColor={palette.success} loading={actionLoading} onPress={handleMarkRecovered}>
                    Mark as Recovered
                  </Button>
                )}
                <Button mode="outlined" icon="trash-can-outline" textColor={palette.danger} loading={actionLoading} onPress={handleDelete}>
                  Delete Report
                </Button>
              </>
            )}
          </View>
        </View>
      </ScrollView>

      <AppDialog
        visible={dialog.visible}
        tone={dialog.tone}
        title={dialog.title}
        message={dialog.message}
        confirmLabel={dialog.confirmLabel}
        cancelLabel={dialog.cancelLabel}
        onConfirm={dialog.onConfirm}
        onDismiss={closeDialog}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg, height: Platform.OS === 'web' ? '100vh' : '100%' },
  appbar: { backgroundColor: palette.surface, borderBottomWidth: 1, borderBottomColor: palette.border },
  scroll: { padding: spacing.md, paddingBottom: spacing.xl },
  container: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  hero: { width: '100%', height: 220, borderRadius: 18 },
  heroEmpty: { backgroundColor: palette.surface, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: palette.border, marginBottom: spacing.md },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.sm },
  card: { backgroundColor: palette.surface, borderRadius: 18, borderWidth: 1, borderColor: palette.border, overflow: 'hidden' },
});
