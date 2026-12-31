import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, Image, Alert, Platform } from 'react-native';
import {
  Appbar, SegmentedButtons, Surface, Text, TextInput, Button,
  Chip, Card, HelperText, List, Divider, Portal, Modal, IconButton,
} from 'react-native-paper';
import { CameraView, useCameraPermissions } from 'expo-camera';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { API_BASE } from '../config';
import { palette, spacing } from '../theme';
import { DEFAULT_CATEGORY_NAMES, fetchActiveCategoryNames } from '../services/categories';

export default function QRCodeScreen({ route, navigation }) {
  const [categories, setCategories] = useState(DEFAULT_CATEGORY_NAMES);
  const [activeTab, setActiveTab] = useState(route.params?.initialTab || 'scan');
  const [codeInput, setCodeInput] = useState('');
  const [scanResult, setScanResult] = useState(null);
  const [scanError, setScanError] = useState('');
  const [foundLocation, setFoundLocation] = useState('');
  const [finderNote, setFinderNote] = useState('');
  const [loading, setLoading] = useState(false);

  // Live Camera Scanner
  const [cameraOpen, setCameraOpen] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();

  // Pre-register Preventive QR Modal
  const [preModal, setPreModal] = useState(false);
  const [preTitle, setPreTitle] = useState('');
  const [preCategory, setPreCategory] = useState('Electronics');
  const [preDesc, setPreDesc] = useState('');

  const [myQRs, setMyQRs] = useState([]);
  const [myItems, setMyItems] = useState([]);

  const showAlert = (title, msg) => {
    if (Platform.OS === 'web') window.alert(`${title}\n\n${msg}`);
    else Alert.alert(title, msg);
  };

  const loadMyQRData = async () => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      const [qrRes, itemsRes, catNames] = await Promise.all([
        axios.get(`${API_BASE}/qr/my`, { headers: { Authorization: `Bearer ${token}` } }),
        axios.get(`${API_BASE}/items?mine=true`, { headers: { Authorization: `Bearer ${token}` } }),
        fetchActiveCategoryNames({ includeAll: false }),
      ]);
      setCategories(catNames);
      setMyQRs(qrRes.data || []);
      setMyItems(itemsRes.data || []);
    } catch (err) {
      console.log('Load QR error:', err.message);
    }
  };

  useEffect(() => { loadMyQRData(); }, []);

  const lookupCode = async (rawCode) => {
    const trimmed = String(rawCode || codeInput).trim().toUpperCase();
    if (!trimmed) {
      setScanError('Enter or scan a QR tracking code (e.g., SMUIRS-AFEB573D).');
      return;
    }
    setCodeInput(trimmed);
    setLoading(true);
    setScanError('');
    setScanResult(null);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.get(`${API_BASE}/qr/scan/${encodeURIComponent(trimmed)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setScanResult(res.data);
    } catch (err) {
      setScanError(err.response?.data?.error || 'Unrecognized or invalid QR code.');
    } finally {
      setLoading(false);
    }
  };

  const openCameraScanner = async () => {
    if (Platform.OS === 'web') {
      showAlert('Mobile Feature', 'Live camera scanning works on Expo Go (Android/iOS). On web, enter the tracking code directly.');
      return;
    }
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        showAlert('Permission Denied', 'Camera permission is required to scan QR codes.');
        return;
      }
    }
    setCameraOpen(true);
  };

  const handleBarcodeScanned = ({ data }) => {
    setCameraOpen(false);
    if (data) lookupCode(data);
  };

  const handleNotifyOwner = async () => {
    if (!scanResult?.qrCode?.codeString) return;
    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.post(
        `${API_BASE}/qr/notify/${encodeURIComponent(scanResult.qrCode.codeString)}`,
        { foundLocation, note: finderNote },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      showAlert('Owner Notified', res.data.message);
      setFoundLocation('');
      setFinderNote('');
    } catch (err) {
      showAlert('Error', err.response?.data?.error || 'Failed to notify owner.');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateForItem = async (itemId) => {
    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.post(`${API_BASE}/qr/generate/${itemId}`, {}, { headers: { Authorization: `Bearer ${token}` } });
      showAlert('QR Tag Generated', `Tracking Code: ${res.data.qrCode.codeString}`);
      await loadMyQRData();
    } catch (err) {
      showAlert('Error', 'Failed to generate QR code.');
    } finally {
      setLoading(false);
    }
  };

  const handlePreRegister = async () => {
    if (!preTitle.trim()) {
      showAlert('Required', 'Please enter your belonging name (e.g., MacBook Pro, Student ID).');
      return;
    }
    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.post(
        `${API_BASE}/qr/preregister`,
        { title: preTitle.trim(), category: preCategory, description: preDesc.trim() },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setPreModal(false);
      setPreTitle('');
      setPreDesc('');
      showAlert('Preventive QR Tag Created!', `Print & attach code ${res.data.qrCode.codeString} to your item.`);
      await loadMyQRData();
    } catch (err) {
      showAlert('Error', err.response?.data?.error || 'Failed to create preventive QR tag.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadQR = (qr) => {
    if (Platform.OS === 'web') {
      const link = document.createElement('a');
      link.href = qr.imageUrl;
      link.download = `${qr.codeString}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      showAlert('Printable QR Tag', `Tracking Code: ${qr.codeString}\nTake a screenshot of this sticker card to print and attach.`);
    }
  };

  const itemsWithoutQR = myItems.filter(item => !myQRs.some(q => q.itemId?._id === item._id));

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction onPress={() => navigation.goBack()} color={palette.text} />
        <Appbar.Content title="QR Code Tracking" titleStyle={{ color: palette.text, fontWeight: '700' }} />
        <Appbar.Action icon="plus-box-outline" color={palette.secondary} onPress={() => { setActiveTab('my'); setPreModal(true); }} />
      </Appbar.Header>

      <View style={styles.tabWrap}>
        <SegmentedButtons
          value={activeTab}
          onValueChange={(v) => { setActiveTab(v); if (v === 'my') loadMyQRData(); }}
          buttons={[
            { value: 'scan', label: 'Scan / Lookup', icon: 'qrcode-scan' },
            { value: 'my', label: `My QR Tags (${myQRs.length})`, icon: 'qrcode' },
          ]}
        />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.container}>
          {activeTab === 'scan' ? (
            <>
              {cameraOpen ? (
                <Surface style={styles.cameraCard} elevation={2}>
                  <CameraView
                    style={styles.camera}
                    facing="back"
                    barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                    onBarcodeScanned={handleBarcodeScanned}
                  />
                  <Button mode="contained" buttonColor={palette.danger} onPress={() => setCameraOpen(false)} style={{ marginTop: spacing.sm }}>
                    Close Camera
                  </Button>
                </Surface>
              ) : (
                <Surface style={styles.card} elevation={2}>
                  <Text variant="titleMedium" style={{ color: palette.text, fontWeight: '700' }}>Scan or Lookup Tagged Item</Text>
                  <Text variant="bodySmall" style={{ color: palette.textMuted, marginTop: 4, marginBottom: spacing.md }}>
                    Scan a SMUIRS QR sticker with your camera or enter the tracking code below. Owner contact details stay completely private.
                  </Text>

                  <Button mode="contained" icon="camera-outline" buttonColor={palette.secondary} textColor="#FFFFFF" onPress={openCameraScanner} style={{ marginBottom: spacing.md }}>
                    Scan QR Code with Camera
                  </Button>

                  <TextInput
                    mode="outlined"
                    label="Manual Tracking Code"
                    placeholder="SMUIRS-AFEB573D"
                    value={codeInput}
                    onChangeText={setCodeInput}
                    autoCapitalize="characters"
                    left={<TextInput.Icon icon="qrcode" />}
                    style={styles.input}
                    onSubmitEditing={() => lookupCode()}
                  />
                  {scanError ? <HelperText type="error" visible>{scanError}</HelperText> : null}

                  <Button mode="outlined" icon="magnify" onPress={() => lookupCode()} loading={loading} style={{ marginTop: spacing.xs }}>
                    Lookup Tracking Code
                  </Button>
                </Surface>
              )}

              {scanResult && (
                <Card style={styles.resultCard} mode="elevated">
                  <Card.Content>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm }}>
                      <Chip compact style={{ backgroundColor: scanResult.alreadyRecovered ? palette.successSoft : palette.primarySoft }}
                        textStyle={{ color: scanResult.alreadyRecovered ? palette.success : palette.primary, fontWeight: '700', fontSize: 10 }}>
                        {scanResult.alreadyRecovered ? 'ALREADY RECOVERED' : 'ACTIVE TRACKED ITEM'}
                      </Chip>
                      <Text variant="labelMedium" style={{ color: palette.warning, fontWeight: '700' }}>{scanResult.qrCode.codeString}</Text>
                    </View>

                    <Text variant="titleLarge" style={{ color: palette.text, fontWeight: '800' }}>{scanResult.item.title}</Text>
                    <Text variant="bodySmall" style={{ color: palette.textMuted, marginVertical: 4 }}>
                      {scanResult.item.category} • {scanResult.item.university}
                    </Text>
                    <Text variant="bodyMedium" style={{ color: palette.text, marginBottom: spacing.md }}>{scanResult.item.description}</Text>

                    <Chip icon="lock-outline" style={{ backgroundColor: palette.secondarySoft, marginBottom: spacing.md }} textStyle={{ color: palette.secondary, fontSize: 11 }}>
                      {scanResult.notice}
                    </Chip>

                    {!scanResult.alreadyRecovered && !scanResult.item.isOwnItem && (
                      <>
                        <TextInput mode="outlined" dense label="Found Location (Optional)" value={foundLocation} onChangeText={setFoundLocation} style={styles.input} />
                        <TextInput mode="outlined" dense label="Message for Owner (Optional)" value={finderNote} onChangeText={setFinderNote} style={styles.input} />
                        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                          <Button mode="contained" icon="bell-ring-outline" buttonColor={palette.secondary} textColor="#FFFFFF" onPress={handleNotifyOwner} loading={loading} style={{ flex: 1 }}>
                            Notify Owner
                          </Button>
                          <Button mode="outlined" icon="message-lock-outline" onPress={() => navigation.navigate('Chat', { receiverId: scanResult.item.ownerId, itemId: scanResult.item._id, itemTitle: scanResult.item.title })} style={{ flex: 1 }}>
                            Anon Chat
                          </Button>
                        </View>
                      </>
                    )}
                  </Card.Content>
                </Card>
              )}
            </>
          ) : (
            <>
              <Button mode="contained" icon="shield-plus-outline" buttonColor={palette.secondary} textColor="#FFFFFF" onPress={() => setPreModal(true)} style={{ marginBottom: spacing.md, borderRadius: 12 }} contentStyle={{ height: 46 }}>
                Pre-Register Personal Belonging (Preventive QR)
              </Button>

              {myQRs.length > 0 && (
                <>
                  <Text variant="titleSmall" style={styles.sectionTitle}>Printable QR Sticker Tags</Text>
                  {myQRs.map((qr) => (
                    <Card key={qr._id} style={styles.stickerCard} mode="elevated">
                      <Card.Content style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <View style={styles.stickerBox}>
                          <Image source={{ uri: qr.imageUrl }} style={styles.qrImg} />
                          <Text style={styles.stickerFooter}>LOST? SCAN SMUIRS</Text>
                        </View>
                        <View style={{ flex: 1, marginLeft: spacing.md }}>
                          <Text variant="titleMedium" style={{ color: palette.text, fontWeight: '700' }}>{qr.itemId?.title}</Text>
                          <Text variant="labelLarge" style={{ color: palette.warning, marginTop: 2 }}>{qr.codeString}</Text>
                          <Text variant="bodySmall" style={{ color: palette.textMuted, marginBottom: spacing.sm }}>
                            {qr.itemId?.type === 'registered' ? 'PRE-REGISTERED' : (qr.itemId?.type || '').toUpperCase()} • Scans: {qr.scanCount}
                          </Text>
                          <Button mode="contained-tonal" compact icon="download-outline" onPress={() => handleDownloadQR(qr)} style={{ alignSelf: 'flex-start' }}>
                            Download Sticker
                          </Button>
                        </View>
                      </Card.Content>
                    </Card>
                  ))}
                </>
              )}

              <Text variant="titleSmall" style={styles.sectionTitle}>Generate QR for Existing Reports</Text>
              <Surface style={styles.card} elevation={1}>
                {itemsWithoutQR.length === 0 ? (
                  <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                    {myItems.length === 0 ? 'Pre-register a belonging above or report an item first.' : 'All your items already have QR tags.'}
                  </Text>
                ) : (
                  itemsWithoutQR.map((item, idx) => (
                    <View key={item._id}>
                      {idx > 0 && <Divider />}
                      <List.Item
                        title={item.title}
                        description={`${item.type.toUpperCase()} • ${item.category}`}
                        right={() => (
                          <Button mode="contained" compact icon="qrcode" onPress={() => handleGenerateForItem(item._id)} loading={loading} style={{ alignSelf: 'center' }}>
                            Generate
                          </Button>
                        )}
                      />
                    </View>
                  ))
                )}
              </Surface>
            </>
          )}
        </View>
      </ScrollView>

      {/* Pre-Register Belonging Modal */}
      <Portal>
        <Modal visible={preModal} onDismiss={() => setPreModal(false)} contentContainerStyle={styles.modalBox}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text variant="titleMedium" style={{ color: palette.text, fontWeight: '700' }}>Pre-Register Belonging</Text>
            <IconButton icon="close" size={20} onPress={() => setPreModal(false)} />
          </View>
          <Text variant="bodySmall" style={{ color: palette.textMuted, marginBottom: spacing.md }}>
            Create a QR sticker to attach to your laptop, water bottle, or ID card before you lose it.
          </Text>
          <TextInput mode="outlined" dense label="Belonging Name *" placeholder="e.g., MacBook Air M2" value={preTitle} onChangeText={setPreTitle} style={styles.input} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.sm }}>
            {categories.map(c => (
              <Chip key={c} compact selected={preCategory === c} onPress={() => setPreCategory(c)} style={{ marginRight: 6, marginBottom: 6 }}>
                {c}
              </Chip>
            ))}
          </View>
          <TextInput mode="outlined" dense label="Note (Optional)" placeholder="e.g., Silver laptop with CS sticker" value={preDesc} onChangeText={setPreDesc} style={styles.input} />
          <Button mode="contained" icon="qrcode" buttonColor={palette.secondary} textColor="#FFFFFF" onPress={handlePreRegister} loading={loading}>
            Generate Preventive QR Tag
          </Button>
        </Modal>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg, height: Platform.OS === 'web' ? '100vh' : '100%' },
  appbar: { backgroundColor: palette.surface, borderBottomWidth: 1, borderBottomColor: palette.border },
  tabWrap: { padding: spacing.md, maxWidth: 680, width: '100%', alignSelf: 'center' },
  scroll: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
  container: { width: '100%', maxWidth: 680, alignSelf: 'center' },
  card: { backgroundColor: palette.surface, borderRadius: 18, padding: spacing.md, marginBottom: spacing.md, borderWidth: 1, borderColor: palette.border },
  cameraCard: { backgroundColor: palette.surface, borderRadius: 18, padding: spacing.md, marginBottom: spacing.md, overflow: 'hidden' },
  camera: { width: '100%', height: 320, borderRadius: 14 },
  resultCard: { backgroundColor: palette.surface, borderRadius: 18, marginBottom: spacing.md, borderWidth: 1, borderColor: palette.border },
  stickerCard: { backgroundColor: palette.surface, borderRadius: 18, marginBottom: spacing.md, borderWidth: 1, borderColor: palette.primary },
  stickerBox: { backgroundColor: '#fff', borderRadius: 12, padding: 6, alignItems: 'center' },
  stickerFooter: { color: '#0B1120', fontSize: 8, fontWeight: '900', marginTop: 3, letterSpacing: 0.5 },
  input: { marginBottom: spacing.sm, backgroundColor: palette.surfaceAlt },
  sectionTitle: { color: palette.text, fontWeight: '700', marginBottom: spacing.sm, marginTop: spacing.xs },
  qrImg: { width: 96, height: 96 },
  modalBox: {
    backgroundColor: palette.surface, margin: spacing.md, padding: spacing.lg,
    borderRadius: 20, maxWidth: 440, width: '92%', alignSelf: 'center', borderWidth: 1, borderColor: palette.border,
  },
});
