import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, FlatList, Alert, Platform, KeyboardAvoidingView, Image, ScrollView } from 'react-native';
import {
  Appbar, Surface, Text, TextInput, IconButton, Avatar, Badge,
  Card, Chip, ActivityIndicator,
} from 'react-native-paper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { io } from 'socket.io-client';
import axios from 'axios';
import { API_BASE, SERVER_URL } from '../config';
import { palette, spacing } from '../theme';

const QUICK_MEETUPS = [
  'Meet at Main Security Desk',
  'Meet at Library Reception',
  'Meet at Cafeteria Entrance',
];

export default function ChatScreen({ route, navigation }) {
  const params = route.params || {};
  const [activeThread, setActiveThread] = useState(
    params.conversationId || params.receiverId
      ? {
          conversationId: params.conversationId || null,
          receiverId: params.receiverId || null,
          itemId: params.itemId || null,
          claimId: params.claimId || null,
          title: params.itemTitle || params.anonymousLabel || 'Anonymous Chat',
        }
      : null
  );

  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [otherTyping, setOtherTyping] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const flatListRef = useRef(null);
  const socketRef = useRef(null);

  const showAlert = (title, msg) => {
    if (Platform.OS === 'web') window.alert(`${title}\n\n${msg}`);
    else Alert.alert(title, msg);
  };

  const fetchConversations = async () => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.get(`${API_BASE}/messages/conversations`, { headers: { Authorization: `Bearer ${token}` } });
      setConversations(res.data || []);
    } catch (err) {
      console.log('Fetch conversations error:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchMessages = async (cid) => {
    if (!cid) { setMessages([]); setLoading(false); return; }
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.get(`${API_BASE}/messages/thread/${encodeURIComponent(cid)}`, { headers: { Authorization: `Bearer ${token}` } });
      setMessages(res.data || []);
    } catch (err) {
      console.log('Fetch thread error:', err.message);
    } finally {
      setLoading(false);
    }
  };

  // Connect real-time Socket.io
  useEffect(() => {
    let mounted = true;
    const connectSocket = async () => {
      const token = await AsyncStorage.getItem('userToken');
      if (!token || !mounted) return;
      const socket = io(SERVER_URL, { auth: { token }, transports: ['websocket', 'polling'] });
      socketRef.current = socket;

      socket.on('message:new', (msg) => {
        if (activeThread?.conversationId && msg.conversationId === activeThread.conversationId) {
          setMessages(prev => (prev.some(m => m._id === msg._id) ? prev : [...prev, msg]));
        } else {
          fetchConversations();
        }
      });

      socket.on('typing', ({ conversationId, isTyping }) => {
        if (activeThread?.conversationId === conversationId) {
          setOtherTyping(isTyping);
        }
      });

      if (activeThread?.conversationId) {
        socket.emit('conversation:join', activeThread.conversationId);
      }
    };

    connectSocket();
    return () => {
      mounted = false;
      if (socketRef.current) socketRef.current.disconnect();
    };
  }, [activeThread?.conversationId]);

  useEffect(() => {
    setLoading(true);
    if (activeThread) fetchMessages(activeThread.conversationId);
    else fetchConversations();
  }, [activeThread?.conversationId]);

  const sendMessagePayload = async ({ content = '', imageUrl = '' }) => {
    if (!content.trim() && !imageUrl) return;
    setSending(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.post(
        `${API_BASE}/messages/send`,
        {
          conversationId: activeThread.conversationId,
          receiverId: activeThread.receiverId,
          itemId: activeThread.itemId,
          claimId: activeThread.claimId,
          content: content.trim(),
          imageUrl,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setInputText('');
      if (socketRef.current && activeThread.conversationId) {
        socketRef.current.emit('typing', { conversationId: activeThread.conversationId, isTyping: false });
      }
      if (!activeThread.conversationId && res.data.conversationId) {
        setActiveThread(prev => ({ ...prev, conversationId: res.data.conversationId }));
      }
      setMessages(prev => (prev.some(m => m._id === res.data._id) ? prev : [...prev, res.data]));
    } catch (err) {
      showAlert('Error', err.response?.data?.error || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleSendPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true, quality: 0.4, base64: true,
    });
    if (!result.canceled && result.assets?.[0]) {
      const a = result.assets[0];
      const imageUrl = a.base64 ? `data:image/jpeg;base64,${a.base64}` : a.uri;
      await sendMessagePayload({ content: 'Verification photo attached', imageUrl });
    }
  };

  const handleTypingChange = (txt) => {
    setInputText(txt);
    if (socketRef.current && activeThread?.conversationId) {
      socketRef.current.emit('typing', { conversationId: activeThread.conversationId, isTyping: txt.length > 0 });
    }
  };

  const handleReportMessage = async (msgId) => {
    const doReport = async () => {
      try {
        const token = await AsyncStorage.getItem('userToken');
        const res = await axios.post(`${API_BASE}/messages/${msgId}/report`, { reason: 'Reported as inappropriate' }, { headers: { Authorization: `Bearer ${token}` } });
        showAlert('Reported', res.data.message);
      } catch (err) {
        showAlert('Error', 'Failed to report message.');
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm('Flag this message for administrator review?')) doReport();
    } else {
      Alert.alert('Report Message', 'Flag this message for admin review?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Report', style: 'destructive', onPress: doReport },
      ]);
    }
  };

  if (!activeThread) {
    return (
      <View style={styles.root}>
        <Appbar.Header style={styles.appbar}>
          <Appbar.BackAction onPress={() => navigation.goBack()} color={palette.text} />
          <Appbar.Content title="Anonymous Messages" titleStyle={{ color: palette.text, fontWeight: '700' }} />
          <Appbar.Action icon="refresh" color={palette.primary} onPress={fetchConversations} />
        </Appbar.Header>

        <View style={styles.privacyBanner}>
          <Chip icon="shield-lock-outline" compact style={{ backgroundColor: palette.secondarySoft }} textStyle={{ color: palette.secondary, fontSize: 11 }}>
            Real-Time Identity Protection — emails & phones never shared
          </Chip>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={palette.primary} style={{ marginTop: 60 }} />
        ) : (
          <FlatList
            data={conversations}
            keyExtractor={(c) => c.conversationId}
            contentContainerStyle={styles.list}
            renderItem={({ item: c }) => (
              <Card
                style={styles.threadCard}
                mode="elevated"
                onPress={() => setActiveThread({ conversationId: c.conversationId, receiverId: c.otherUserId, itemId: c.item?._id, title: c.item?.title || c.anonymousLabel })}
              >
                <Card.Content style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Avatar.Icon size={44} icon="incognito" style={{ backgroundColor: palette.primarySoft }} color={palette.primary} />
                  <View style={{ flex: 1, marginLeft: spacing.md }}>
                    <Text variant="titleSmall" style={{ color: palette.text, fontWeight: '700' }}>{c.anonymousLabel}</Text>
                    {c.item && <Text variant="labelSmall" style={{ color: palette.primary }}>Item: {c.item.title}</Text>}
                    <Text variant="bodySmall" style={{ color: palette.textMuted, marginTop: 2 }} numberOfLines={1}>{c.lastMessage}</Text>
                  </View>
                  {c.unreadCount > 0 && <Badge style={{ backgroundColor: palette.danger }}>{c.unreadCount}</Badge>}
                </Card.Content>
              </Card>
            )}
            ListEmptyComponent={
              <View style={styles.empty}>
                <IconButton icon="message-lock-outline" size={48} iconColor={palette.primary} />
                <Text variant="titleMedium" style={{ color: palette.text }}>No Conversations Yet</Text>
                <Text variant="bodySmall" style={{ color: palette.textMuted, textAlign: 'center', marginTop: 4 }}>
                  Open any item or approved claim and tap "Message Anonymously".
                </Text>
              </View>
            }
          />
        )}
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction
          onPress={() => (params.conversationId || params.receiverId ? navigation.goBack() : setActiveThread(null))}
          color={palette.text}
        />
        <Appbar.Content
          title={activeThread.title}
          subtitle={otherTyping ? 'Typing...' : 'Live Anonymous Thread'}
          titleStyle={{ color: palette.text, fontWeight: '700', fontSize: 17 }}
          subtitleStyle={{ color: palette.secondary, fontSize: 11 }}
        />
      </Appbar.Header>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        {loading ? (
          <ActivityIndicator size="large" color={palette.primary} style={{ marginTop: 60 }} />
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(m) => m._id}
            contentContainerStyle={styles.chatList}
            onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
            renderItem={({ item: m }) => (
              <View style={[styles.bubbleRow, m.isMe ? { justifyContent: 'flex-end' } : { justifyContent: 'flex-start' }]}>
                <Surface style={[styles.bubble, m.isMe ? styles.myBubble : styles.theirBubble]} elevation={1}>
                  <Text variant="labelSmall" style={{ color: m.isMe ? 'rgba(255,255,255,0.8)' : palette.textMuted, marginBottom: 2 }}>{m.senderLabel}</Text>
                  {m.imageUrl ? <Image source={{ uri: m.imageUrl }} style={styles.chatImg} /> : null}
                  {m.content ? <Text variant="bodyMedium" style={{ color: m.isMe ? '#FFFFFF' : palette.text }}>{m.content}</Text> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', marginTop: 4 }}>
                    <Text variant="labelSmall" style={{ color: m.isMe ? 'rgba(255,255,255,0.75)' : palette.textMuted, fontSize: 10 }}>
                      {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      {m.isMe ? (m.isRead ? ' ✓✓' : ' ✓') : ''}
                    </Text>
                    {!m.isMe && (
                      <IconButton icon="flag-outline" size={14} iconColor={palette.danger} onPress={() => handleReportMessage(m._id)} style={{ margin: 0, marginLeft: 4 }} />
                    )}
                  </View>
                </Surface>
              </View>
            )}
          />
        )}

        {/* 1-Tap Safe Campus Meetup Suggestions */}
        <View style={styles.meetupBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: spacing.sm, gap: 6 }}>
            {QUICK_MEETUPS.map((spot) => (
              <Chip key={spot} compact icon="map-marker-check-outline" onPress={() => sendMessagePayload({ content: `Let's ${spot.toLowerCase()} for a safe handover.` })} style={{ backgroundColor: palette.surfaceAlt }}>
                {spot}
              </Chip>
            ))}
          </ScrollView>
        </View>

        <Surface style={styles.inputBar} elevation={3}>
          <IconButton icon="image-plus" iconColor={palette.secondary} onPress={handleSendPhoto} disabled={sending} />
          <TextInput
            mode="outlined"
            dense
            placeholder="Write an anonymous message..."
            value={inputText}
            onChangeText={handleTypingChange}
            onSubmitEditing={() => sendMessagePayload({ content: inputText })}
            style={{ flex: 1, backgroundColor: palette.surfaceAlt, marginRight: spacing.xs }}
          />
          <IconButton
            icon="send"
            mode="contained"
            containerColor={palette.primary}
            iconColor="#fff"
            disabled={!inputText.trim() || sending}
            onPress={() => sendMessagePayload({ content: inputText })}
          />
        </Surface>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg, height: Platform.OS === 'web' ? '100vh' : '100%' },
  appbar: { backgroundColor: palette.surface, borderBottomWidth: 1, borderBottomColor: palette.border },
  privacyBanner: { padding: spacing.sm, alignItems: 'center' },
  list: { padding: spacing.md, maxWidth: 680, width: '100%', alignSelf: 'center' },
  threadCard: { backgroundColor: palette.surface, borderRadius: 16, marginBottom: spacing.sm, borderWidth: 1, borderColor: palette.border },
  chatList: { padding: spacing.md, maxWidth: 680, width: '100%', alignSelf: 'center' },
  bubbleRow: { flexDirection: 'row', marginBottom: spacing.sm },
  bubble: { maxWidth: '80%', borderRadius: 16, padding: spacing.sm + 4 },
  myBubble: { backgroundColor: palette.primary, borderBottomRightRadius: 4 },
  theirBubble: { backgroundColor: palette.surfaceAlt, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: palette.border },
  chatImg: { width: 200, height: 150, borderRadius: 10, marginBottom: 6 },
  meetupBar: { paddingVertical: 6, maxWidth: 680, width: '100%', alignSelf: 'center' },
  inputBar: {
    flexDirection: 'row', alignItems: 'center', padding: spacing.xs,
    backgroundColor: palette.surface, borderTopWidth: 1, borderTopColor: palette.border,
    maxWidth: 680, width: '100%', alignSelf: 'center',
  },
  empty: { alignItems: 'center', marginTop: 64, paddingHorizontal: spacing.lg },
});
