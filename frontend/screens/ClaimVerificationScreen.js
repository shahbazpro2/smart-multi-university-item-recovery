import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, Alert, Platform } from 'react-native';
import {
  Appbar, Surface, Text, TextInput, Button, Chip, Card,
  ActivityIndicator, HelperText, Avatar, IconButton, ProgressBar, Divider,
} from 'react-native-paper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { API_BASE } from '../config';
import { palette, spacing } from '../theme';

export default function ClaimVerificationScreen({ route, navigation }) {
  const { itemId, compareItemId, item } = route.params || {};
  const [claim, setClaim] = useState(null);
  const [answers, setAnswers] = useState({});
  const [myClaims, setMyClaims] = useState([]);
  const [rankedData, setRankedData] = useState(null);
  const [pinInputs, setPinInputs] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [resultMsg, setResultMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const showAlert = (title, msg) => {
    if (Platform.OS === 'web') window.alert(`${title}\n\n${msg}`);
    else Alert.alert(title, msg);
  };

  useEffect(() => {
    if (compareItemId) loadRankedCandidates(compareItemId);
    else if (itemId) initiateClaim(itemId);
    else loadMyClaims();
  }, [itemId, compareItemId]);

  const loadRankedCandidates = async (targetItemId) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.get(`${API_BASE}/claims/item/${targetItemId}/ranked`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setRankedData(res.data);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Could not load AI-ranked candidates.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAuthentic = async (claimId) => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.post(
        `${API_BASE}/claims/${claimId}/select-authentic`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      showAlert('Authentic Match Selected!', res.data.message);
      loadRankedCandidates(compareItemId);
    } catch (err) {
      showAlert('Error', err.response?.data?.error || 'Failed to select candidate.');
    }
  };

  const initiateClaim = async (targetItemId) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.post(`${API_BASE}/claims/initiate/${targetItemId}`, {}, { headers: { Authorization: `Bearer ${token}` } });
      setClaim(res.data.claim);
    } catch (err) {
      if (err.response?.data?.claim) setClaim(err.response.data.claim);
      setErrorMsg(err.response?.data?.error || 'Could not initiate claim.');
    } finally {
      setLoading(false);
    }
  };

  const loadMyClaims = async () => {
    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.get(`${API_BASE}/claims/my`, { headers: { Authorization: `Bearer ${token}` } });
      setMyClaims(res.data || []);
    } catch (err) {
      console.log('Load claims error:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitAnswers = async () => {
    if (!claim) return;
    const unanswered = (claim.questions || []).some(q => !(answers[q.id] || '').trim());
    if (unanswered) {
      setErrorMsg('Please answer all verification questions before submitting.');
      return;
    }
    setErrorMsg('');
    setSubmitting(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.post(
        `${API_BASE}/claims/${claim._id}/verify`,
        { answers: claim.questions.map(q => ({ id: q.id, answer: answers[q.id] || '' })) },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setClaim(res.data.claim);
      setResultMsg(res.data.message);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Failed to verify answers.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmHandover = async (claimId) => {
    const pin = (pinInputs[claimId] || '').trim();
    if (pin.length !== 4) {
      showAlert('Invalid PIN', 'Enter the 4-digit Handover PIN provided by the owner.');
      return;
    }
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.post(
        `${API_BASE}/claims/${claimId}/confirm-handover`,
        { pin },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      showAlert('Handover Confirmed!', res.data.message);
      loadMyClaims();
    } catch (err) {
      showAlert('Verification Failed', err.response?.data?.error || 'Incorrect Handover PIN.');
    }
  };

  const statusColor = (status) => {
    if (status === 'approved') return palette.success;
    if (status === 'under_review') return palette.warning;
    if (status === 'rejected') return palette.danger;
    return palette.primary;
  };

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction onPress={() => navigation.goBack()} color={palette.text} />
        <Appbar.Content
          title={compareItemId ? 'AI Ranked Candidates' : itemId ? 'AI Claim Verification' : 'Claims & Handover'}
          titleStyle={{ color: palette.text, fontWeight: '700' }}
        />
      </Appbar.Header>

      {loading ? (
        <ActivityIndicator size="large" color={palette.primary} style={{ marginTop: 60 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.container}>
            {compareItemId ? (
              <>
                {errorMsg ? <HelperText type="error" visible style={{ marginBottom: spacing.sm }}>{errorMsg}</HelperText> : null}
                <Surface style={styles.card} elevation={2}>
                  <Text variant="labelSmall" style={{ color: palette.secondary, fontWeight: '700' }}>AI MULTI-CANDIDATE RANKING</Text>
                  <Text variant="titleLarge" style={{ color: palette.text, fontWeight: '800', marginTop: 2 }}>
                    {rankedData?.item?.title || item?.title}
                  </Text>
                  <Text variant="bodySmall" style={{ color: palette.textMuted, marginTop: 4 }}>
                    {rankedData?.totalCandidates || 0} candidate(s) answered your verification questions — ranked by AI semantic similarity to find the most authentic match.
                  </Text>
                </Surface>

                {!rankedData?.candidates?.length ? (
                  <View style={styles.empty}>
                    <IconButton icon="account-search-outline" size={48} iconColor={palette.primary} />
                    <Text variant="titleMedium" style={{ color: palette.text }}>No Answers Submitted Yet</Text>
                    <Text variant="bodySmall" style={{ color: palette.textMuted, textAlign: 'center', marginTop: 4 }}>
                      When users answer your verification questions, their AI match scores will be ranked here automatically.
                    </Text>
                  </View>
                ) : (
                  rankedData.candidates.map((cand) => {
                    const score = cand.verificationScore || 0;
                    const pct = Math.round(score * 100);
                    return (
                      <Card key={cand._id} style={[styles.claimCard, cand.isBestMatch && { borderColor: palette.secondary, borderWidth: 1.5 }]} mode="elevated">
                        <Card.Content>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Chip compact style={{ backgroundColor: cand.isBestMatch ? palette.secondarySoft : palette.primarySoft }}
                                textStyle={{ color: cand.isBestMatch ? palette.secondary : palette.primary, fontWeight: '800', fontSize: 11 }}>
                                #{cand.rank} {cand.isBestMatch ? 'BEST AUTHENTIC MATCH' : 'CANDIDATE'}
                              </Chip>
                              <Chip compact style={{ backgroundColor: `${statusColor(cand.claimStatus)}22` }}
                                textStyle={{ color: statusColor(cand.claimStatus), fontWeight: '700', fontSize: 10 }}>
                                {cand.claimStatus.replace('_', ' ').toUpperCase()}
                              </Chip>
                            </View>
                            <Text variant="titleMedium" style={{ color: cand.isBestMatch ? palette.secondary : palette.text, fontWeight: '800' }}>
                              {pct}% AI Match
                            </Text>
                          </View>

                          <Text variant="bodySmall" style={{ color: palette.textMuted, marginTop: 6 }}>
                            {cand.candidateLabel} • {cand.candidateRole.toUpperCase()} • Trust Score: {cand.candidateTrustScore}
                          </Text>

                          <ProgressBar progress={score} color={cand.isBestMatch ? palette.secondary : palette.primary} style={{ height: 6, borderRadius: 4, marginVertical: spacing.sm, backgroundColor: palette.surfaceAlt }} />

                          {(cand.questions || []).map((q, qi) => (
                            <View key={q.id || qi} style={{ backgroundColor: palette.surfaceAlt, borderRadius: 10, padding: spacing.sm, marginBottom: 6 }}>
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                                <Text variant="labelSmall" style={{ color: palette.text, fontWeight: '700', flex: 1 }}>Q{qi + 1}: {q.question}</Text>
                                <Text variant="labelSmall" style={{ color: palette.secondary, fontWeight: '800', marginLeft: 8 }}>
                                  {Math.round((q.score || 0) * 100)}%
                                </Text>
                              </View>
                              <Text variant="bodySmall" style={{ color: palette.text, marginTop: 4 }}>
                                Answer: {q.answer || '(Not answered yet)'}
                              </Text>
                              {q.expectedAnswerText ? (
                                <Text variant="labelSmall" style={{ color: palette.textMuted, marginTop: 2 }}>
                                  Expected: {q.expectedAnswerText}
                                </Text>
                              ) : null}
                            </View>
                          ))}

                          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
                            {cand.claimStatus !== 'approved' && (
                              <Button
                                mode="contained"
                                compact
                                icon="check-decagram"
                                buttonColor={palette.secondary}
                                textColor="#FFFFFF"
                                onPress={() => handleSelectAuthentic(cand._id)}
                                style={{ flex: 1 }}
                              >
                                Select Authentic Match
                              </Button>
                            )}
                            <Button
                              mode="outlined"
                              compact
                              icon="message-lock-outline"
                              onPress={() => navigation.navigate('Chat', {
                                receiverId: cand.claimantId?._id || cand.claimantId,
                                itemId: compareItemId,
                                claimId: cand._id,
                                itemTitle: rankedData?.item?.title || item?.title,
                              })}
                              style={{ flex: 1 }}
                            >
                              Anon Chat
                            </Button>
                          </View>
                        </Card.Content>
                      </Card>
                    );
                  })
                )}
              </>
            ) : itemId ? (
              <>
                {errorMsg ? <HelperText type="error" visible style={{ marginBottom: spacing.sm }}>{errorMsg}</HelperText> : null}

                {claim && (
                  <>
                    <Surface style={styles.card} elevation={2}>
                      <Text variant="labelSmall" style={{ color: palette.textMuted }}>CLAIMING ITEM</Text>
                      <Text variant="titleLarge" style={{ color: palette.text, fontWeight: '800', marginVertical: 4 }}>
                        {claim.itemId?.title || item?.title}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                        <Chip compact style={{ backgroundColor: `${statusColor(claim.claimStatus)}22` }}
                          textStyle={{ color: statusColor(claim.claimStatus), fontWeight: '800', fontSize: 11 }}>
                          {(claim.claimStatus || 'pending').replace('_', ' ').toUpperCase()}
                        </Chip>
                        {claim.verificationScore !== null && claim.verificationScore !== undefined && (
                          <Text variant="labelLarge" style={{ color: palette.text }}>
                            Confidence: {Math.round(claim.verificationScore * 100)}%
                          </Text>
                        )}
                      </View>
                    </Surface>

                    {claim.claimStatus === 'pending' ? (
                      <Surface style={styles.card} elevation={2}>
                        <Text variant="titleMedium" style={{ color: palette.text, fontWeight: '700', marginBottom: 4 }}>
                          AI Ownership Questions
                        </Text>
                        <Text variant="bodySmall" style={{ color: palette.textMuted, marginBottom: spacing.md }}>
                          Answer these dynamically generated questions (including hidden anti-fraud details) to prove ownership.
                        </Text>

                        {(claim.questions || []).map((q, idx) => (
                          <View key={q.id} style={{ marginBottom: spacing.md }}>
                            <Text variant="titleSmall" style={{ color: palette.text, marginBottom: 2 }}>{idx + 1}. {q.question}</Text>
                            {q.hint ? <Text variant="bodySmall" style={{ color: palette.textMuted, marginBottom: 6 }}>{q.hint}</Text> : null}
                            <TextInput
                              mode="outlined"
                              placeholder="Type your answer..."
                              value={answers[q.id] || ''}
                              onChangeText={(txt) => setAnswers(prev => ({ ...prev, [q.id]: txt }))}
                              multiline
                              style={{ backgroundColor: palette.surfaceAlt }}
                            />
                          </View>
                        ))}

                        <Button mode="contained" icon="shield-check-outline" buttonColor={palette.secondary} textColor="#FFFFFF" loading={submitting} disabled={submitting} contentStyle={{ height: 48 }} onPress={handleSubmitAnswers}>
                          Verify Ownership
                        </Button>
                      </Surface>
                    ) : (
                      <Surface style={[styles.card, { alignItems: 'center' }]} elevation={2}>
                        <Avatar.Icon
                          size={60}
                          icon={claim.claimStatus === 'approved' ? 'check-decagram' : claim.claimStatus === 'under_review' ? 'clock-outline' : 'close-circle-outline'}
                          style={{ backgroundColor: `${statusColor(claim.claimStatus)}22`, marginBottom: spacing.md }}
                          color={statusColor(claim.claimStatus)}
                        />
                        <Text variant="titleLarge" style={{ color: palette.text, fontWeight: '800', textAlign: 'center' }}>
                          {claim.claimStatus === 'approved' ? 'Ownership Verified!' : claim.claimStatus === 'under_review' ? 'Queued for Admin Review' : 'Claim Rejected'}
                        </Text>
                        <Text variant="bodyMedium" style={{ color: palette.textMuted, textAlign: 'center', marginTop: spacing.sm }}>
                          {resultMsg || 'Claim verification status updated.'}
                        </Text>

                        {/* 4-Digit Handover PIN for Verified Owner */}
                        {claim.claimStatus === 'approved' && claim.handoverPin && (
                          <Surface style={styles.pinBox} elevation={1}>
                            <Text variant="labelSmall" style={{ color: palette.secondary, letterSpacing: 1 }}>YOUR SAFE HANDOVER PIN</Text>
                            <Text variant="displaySmall" style={{ color: palette.text, fontWeight: '900', letterSpacing: 8, marginVertical: 4 }}>
                              {claim.handoverPin}
                            </Text>
                            <Text variant="bodySmall" style={{ color: palette.textMuted, textAlign: 'center' }}>
                              Share this 4-digit PIN with the finder only when you physically receive your item.
                            </Text>
                          </Surface>
                        )}

                        {claim.claimStatus === 'approved' && (
                          <Button
                            mode="contained"
                            icon="message-lock-outline"
                            style={{ marginTop: spacing.md, width: '100%' }}
                            contentStyle={{ height: 48 }}
                            onPress={() =>
                              navigation.navigate('Chat', {
                                receiverId: claim.finderId,
                                itemId: claim.itemId?._id || itemId,
                                claimId: claim._id,
                                itemTitle: claim.itemId?.title || item?.title,
                              })
                            }
                          >
                            Open Anonymous Chat
                          </Button>
                        )}
                      </Surface>
                    )}
                  </>
                )}
              </>
            ) : (
              /* My Claims & Handover PIN List */
              <>
                {myClaims.length === 0 ? (
                  <View style={styles.empty}>
                    <IconButton icon="shield-check-outline" size={48} iconColor={palette.primary} />
                    <Text variant="titleMedium" style={{ color: palette.text }}>No Claims Yet</Text>
                    <Text variant="bodySmall" style={{ color: palette.textMuted, textAlign: 'center', marginTop: 4 }}>
                      Claims you submit and claims on items you found appear here with Handover PIN confirmation.
                    </Text>
                  </View>
                ) : (
                  myClaims.map((c) => (
                    <Card key={c._id} style={styles.claimCard} mode="elevated">
                      <Card.Content>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Text variant="titleMedium" style={{ color: palette.text, fontWeight: '700', flex: 1 }}>{c.itemId?.title}</Text>
                          <Chip compact style={{ backgroundColor: `${statusColor(c.claimStatus)}22` }}
                            textStyle={{ color: statusColor(c.claimStatus), fontWeight: '700', fontSize: 10 }}>
                            {c.handoverConfirmedAt ? 'HANDOVER DONE' : c.claimStatus.replace('_', ' ').toUpperCase()}
                          </Chip>
                        </View>
                        <Text variant="bodySmall" style={{ color: palette.textMuted, marginTop: 4 }}>
                          Role: {c.isClaimant ? 'Claimant (Owner)' : 'Finder'} • {c.itemId?.location}
                          {c.verificationScore !== null && c.verificationScore !== undefined ? ` • AI Score: ${Math.round(c.verificationScore * 100)}%` : ''}
                        </Text>

                        {/* Owner sees their Handover PIN */}
                        {c.isClaimant && c.claimStatus === 'approved' && c.handoverPin && !c.handoverConfirmedAt && (
                          <Chip icon="key-variant" style={{ backgroundColor: palette.secondarySoft, marginTop: spacing.sm, alignSelf: 'flex-start' }} textStyle={{ color: palette.secondary, fontWeight: '800' }}>
                            Handover PIN: {c.handoverPin}
                          </Chip>
                        )}

                        {/* Finder enters Owner's Handover PIN to close case & earn +25 Trust Score */}
                        {!c.isClaimant && c.claimStatus === 'approved' && !c.handoverConfirmedAt && (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm }}>
                            <TextInput
                              mode="outlined"
                              dense
                              placeholder="4-digit PIN"
                              keyboardType="number-pad"
                              maxLength={4}
                              value={pinInputs[c._id] || ''}
                              onChangeText={(txt) => setPinInputs(prev => ({ ...prev, [c._id]: txt }))}
                              style={{ flex: 1, backgroundColor: palette.surfaceAlt }}
                            />
                            <Button mode="contained" compact buttonColor={palette.success} onPress={() => handleConfirmHandover(c._id)}>
                              Confirm Handover
                            </Button>
                          </View>
                        )}

                        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
                          {c.isClaimant && c.claimStatus === 'pending' && (
                            <Button mode="contained-tonal" compact onPress={() => navigation.navigate('ClaimVerification', { itemId: c.itemId._id, item: c.itemId })}>
                              Resume Verification
                            </Button>
                          )}
                          {c.claimStatus === 'approved' && (
                            <Button mode="outlined" compact icon="message-lock-outline" onPress={() => navigation.navigate('Chat', {
                              receiverId: c.isClaimant ? c.finderId : c.claimantId,
                              itemId: c.itemId._id,
                              claimId: c._id,
                              itemTitle: c.itemId.title,
                            })}>
                              Anonymous Chat
                            </Button>
                          )}
                        </View>
                      </Card.Content>
                    </Card>
                  ))
                )}
              </>
            )}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg, height: Platform.OS === 'web' ? '100vh' : '100%' },
  appbar: { backgroundColor: palette.surface, borderBottomWidth: 1, borderBottomColor: palette.border },
  scroll: { padding: spacing.md, paddingBottom: spacing.xl },
  container: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  card: { backgroundColor: palette.surface, borderRadius: 18, padding: spacing.lg, marginBottom: spacing.md, borderWidth: 1, borderColor: palette.border },
  claimCard: { backgroundColor: palette.surface, borderRadius: 16, marginBottom: spacing.sm, borderWidth: 1, borderColor: palette.border },
  pinBox: {
    backgroundColor: palette.surfaceAlt, borderRadius: 16, padding: spacing.md,
    alignItems: 'center', marginTop: spacing.md, width: '100%', borderWidth: 1, borderColor: palette.secondary,
  },
  empty: { alignItems: 'center', marginTop: 64, paddingHorizontal: spacing.lg },
});
