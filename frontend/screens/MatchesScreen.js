import React, { useState, useEffect } from 'react';
import { View, StyleSheet, FlatList, Image, Alert, Platform, TouchableOpacity } from 'react-native';
import {
  Appbar, Card, Text, Chip, Button, ProgressBar, ActivityIndicator, IconButton, Portal, Modal,
} from 'react-native-paper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { API_BASE } from '../config';
import { palette, spacing } from '../theme';
import BottomNav from '../components/BottomNav';

export default function MatchesScreen({ navigation }) {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [postModal, setPostModal] = useState(false);

  const showAlert = (title, msg) => {
    if (Platform.OS === 'web') window.alert(`${title}\n\n${msg}`);
    else Alert.alert(title, msg);
  };

  const fetchMatches = async () => {
    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const userStr = await AsyncStorage.getItem('userData');
      if (userStr) {
        const u = JSON.parse(userStr);
        setCurrentUserId(u._id || u.id);
      }
      const res = await axios.get(`${API_BASE}/matches`, { headers: { Authorization: `Bearer ${token}` } });
      setMatches(res.data || []);
    } catch (err) {
      console.log('Fetch matches error:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMatches();
    const unsub = navigation.addListener('focus', fetchMatches);
    return unsub;
  }, [navigation]);

  const updateMatchStatus = async (matchId, status) => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      await axios.put(`${API_BASE}/matches/${matchId}/status`, { status }, { headers: { Authorization: `Bearer ${token}` } });
      showAlert('Match Updated', `Match marked as ${status}.`);
      fetchMatches();
    } catch (err) {
      showAlert('Error', 'Failed to update match.');
    }
  };

  const renderMatch = ({ item: m }) => {
    const score = m.similarityScore || 0;
    const pct = Math.round(score * 100);
    const lost = m.lostItemId;
    const found = m.foundItemId;
    const lostOwnerId = lost?.user?._id || lost?.user;
    const foundOwnerId = found?.user?._id || found?.user;
    const isLostOwner = currentUserId && String(lostOwnerId) === String(currentUserId);
    const otherUserId = isLostOwner ? foundOwnerId : lostOwnerId;

    return (
      <Card style={styles.card} mode="elevated">
        <Card.Content>
          <View style={styles.topRow}>
            <Chip compact icon="auto-fix" style={{ backgroundColor: palette.secondarySoft }} textStyle={{ color: palette.secondary, fontWeight: '800', fontSize: 11 }}>
              {pct}% Overall Match
            </Chip>
            <Chip compact style={{ backgroundColor: palette.primarySoft }} textStyle={{ color: palette.primary, fontSize: 10 }}>
              {(m.matchType || 'hybrid').toUpperCase()}
            </Chip>
            <Chip compact style={{ marginLeft: 'auto', backgroundColor: palette.surfaceAlt }} textStyle={{ color: palette.textMuted, fontSize: 10 }}>
              {(m.matchStatus || 'pending').toUpperCase()}
            </Chip>
          </View>

          <ProgressBar progress={score} color={palette.secondary} style={styles.bar} />

          {/* Explainable AI Score Breakdown */}
          <View style={styles.breakdownRow}>
            {m.visualScore > 0 && (
              <Chip compact style={styles.scoreChip} textStyle={styles.scoreChipText}>
                Visual: {Math.round(m.visualScore * 100)}%
              </Chip>
            )}
            <Chip compact style={styles.scoreChip} textStyle={styles.scoreChipText}>
              Keywords: {Math.round((m.textScore || 0) * 100)}%
            </Chip>
            <Chip compact style={styles.scoreChip} textStyle={styles.scoreChipText}>
              Category: {Math.round((m.categoryScore || 0) * 100)}%
            </Chip>
            <Chip compact style={styles.scoreChip} textStyle={styles.scoreChipText}>
              Location: {Math.round((m.locationScore || 0) * 100)}%
            </Chip>
          </View>

          <View style={styles.compareRow}>
            <TouchableOpacity style={styles.side} onPress={() => navigation.navigate('ItemDetail', { itemId: lost._id, item: lost })}>
              <Text variant="labelSmall" style={{ color: palette.danger, fontWeight: '800', marginBottom: 4 }}>LOST</Text>
              {lost?.images?.[0] ? (
                <Image source={{ uri: lost.images[0] }} style={styles.thumb} />
              ) : (
                <View style={[styles.thumb, styles.thumbEmpty]}>
                  <IconButton icon="image-outline" iconColor={palette.textMuted} size={22} />
                </View>
              )}
              <Text variant="labelLarge" style={{ color: palette.text, marginTop: 6 }} numberOfLines={1}>{lost?.title}</Text>
              <Text variant="bodySmall" style={{ color: palette.textMuted }} numberOfLines={1}>{lost?.location}</Text>
            </TouchableOpacity>

            <IconButton icon="compare-horizontal" iconColor={palette.primary} size={22} />

            <TouchableOpacity style={styles.side} onPress={() => navigation.navigate('ItemDetail', { itemId: found._id, item: found })}>
              <Text variant="labelSmall" style={{ color: palette.success, fontWeight: '800', marginBottom: 4 }}>FOUND</Text>
              {found?.images?.[0] ? (
                <Image source={{ uri: found.images[0] }} style={styles.thumb} />
              ) : (
                <View style={[styles.thumb, styles.thumbEmpty]}>
                  <IconButton icon="image-outline" iconColor={palette.textMuted} size={22} />
                </View>
              )}
              <Text variant="labelLarge" style={{ color: palette.text, marginTop: 6 }} numberOfLines={1}>{found?.title}</Text>
              <Text variant="bodySmall" style={{ color: palette.textMuted }} numberOfLines={1}>{found?.location}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.actions}>
            {m.matchStatus === 'pending' && (
              <>
                <Button mode="contained-tonal" compact onPress={() => updateMatchStatus(m._id, 'accepted')} style={{ flex: 1 }}>Accept</Button>
                <Button mode="outlined" compact textColor={palette.danger} onPress={() => updateMatchStatus(m._id, 'dismissed')} style={{ flex: 1 }}>Dismiss</Button>
              </>
            )}
            {isLostOwner && (
              <Button mode="contained" compact buttonColor={palette.secondary} textColor="#FFFFFF"
                onPress={() => navigation.navigate('ClaimVerification', { itemId: found._id, item: found })} style={{ flex: 1 }}>
                Claim
              </Button>
            )}
            <Button
              mode="outlined"
              compact
              icon={m.canChat === false ? 'lock-outline' : 'message-lock-outline'}
              disabled={m.canChat === false}
              onPress={() => navigation.navigate('Chat', { receiverId: otherUserId, itemId: found._id, itemTitle: found.title })}
              style={{ flex: 1 }}
            >
              {m.canChat === false ? 'Verify to Chat' : 'Chat'}
            </Button>
          </View>
        </Card.Content>
      </Card>
    );
  };

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction onPress={() => navigation.goBack()} color={palette.text} />
        <Appbar.Content title="AI Match Suggestions" titleStyle={{ color: palette.text, fontWeight: '700' }} />
        <Appbar.Action icon="refresh" color={palette.primary} onPress={fetchMatches} />
      </Appbar.Header>

      {loading ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color={palette.primary} />
        </View>
      ) : (
        <FlatList
          data={matches}
          keyExtractor={(item) => item._id}
          renderItem={renderMatch}
          style={{ flex: 1 }}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              <IconButton icon="auto-fix" size={48} iconColor={palette.primary} />
              <Text variant="titleMedium" style={{ color: palette.text }}>No AI Matches Yet</Text>
              <Text variant="bodySmall" style={{ color: palette.textMuted, textAlign: 'center', marginTop: 4 }}>
                When lost and found items share similar photos, categories, or locations, explainable matches appear here automatically.
              </Text>
            </View>
          }
        />
      )}

      <BottomNav activeTab="Matches" navigation={navigation} onOpenPost={() => setPostModal(true)} />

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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg, height: Platform.OS === 'web' ? '100vh' : '100%' },
  appbar: { backgroundColor: palette.surface, borderBottomWidth: 1, borderBottomColor: palette.border },
  list: { padding: spacing.md, paddingBottom: spacing.xl, maxWidth: 680, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: palette.surface, borderRadius: 18, marginBottom: spacing.md, borderWidth: 1, borderColor: palette.border },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing.sm },
  bar: { height: 5, borderRadius: 4, marginBottom: spacing.sm, backgroundColor: palette.surfaceAlt },
  breakdownRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: spacing.md },
  scoreChip: { backgroundColor: palette.surfaceAlt },
  scoreChipText: { color: palette.textMuted, fontSize: 10 },
  compareRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  side: { flex: 1, backgroundColor: palette.surfaceAlt, borderRadius: 12, padding: spacing.sm, alignItems: 'center' },
  thumb: { width: '100%', height: 84, borderRadius: 8 },
  thumbEmpty: { backgroundColor: palette.surface, justifyContent: 'center', alignItems: 'center' },
  actions: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  empty: { alignItems: 'center', marginTop: 64, paddingHorizontal: spacing.lg },
  modalBox: {
    backgroundColor: palette.surface,
    margin: spacing.lg,
    padding: spacing.lg,
    borderRadius: 24,
    maxWidth: 380,
    width: '90%',
    alignSelf: 'center',
  },
});
