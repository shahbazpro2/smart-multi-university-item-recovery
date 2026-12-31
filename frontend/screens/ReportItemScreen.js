import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, Alert, Image, Platform, TouchableOpacity } from 'react-native';
import {
  Appbar, Surface, Text, TextInput, Button, Chip, IconButton, HelperText, Switch,
  Portal, Modal, List, Divider,
} from 'react-native-paper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import axios from 'axios';
import { API_BASE, UNIVERSITY_URL } from '../config';
import { palette, spacing } from '../theme';
import { DEFAULT_CATEGORY_NAMES, fetchActiveCategoryNames } from '../services/categories';

const CAMPUS_ZONES = ['Library', 'Cafeteria', 'CS Lab', 'Parking', 'Auditorium', 'Admin Block', 'Main Gate'];

export default function ReportItemScreen({ route, navigation }) {
  const editItem = route.params?.editItem || null;
  const type = editItem?.type || route.params?.type || 'lost';
  const isLost = type === 'lost';
  const isEdit = Boolean(editItem);

  const [title, setTitle] = useState(editItem?.title || '');
  const [description, setDescription] = useState(editItem?.description || '');
  const [privateDetails, setPrivateDetails] = useState(editItem?.privateDetails || '');
  const [customQuestions, setCustomQuestions] = useState(
    Array.isArray(editItem?.customQuestions) && editItem.customQuestions.length > 0
      ? editItem.customQuestions
      : [{ question: '', expectedAnswer: '' }]
  );
  const [categories, setCategories] = useState(DEFAULT_CATEGORY_NAMES);
  const [category, setCategory] = useState(editItem?.category || 'Electronics');
  const [city, setCity] = useState(editItem?.city || 'Islamabad');
  const [color, setColor] = useState(editItem?.color || '');
  const [brand, setBrand] = useState(editItem?.brand || '');
  const [location, setLocation] = useState(editItem?.location || '');
  const [date, setDate] = useState(
    editItem?.date ? new Date(editItem.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]
  );
  const [qrCodeId, setQrCodeId] = useState(editItem?.qrCodeId || '');
  const [urgent, setUrgent] = useState(Boolean(editItem?.urgent));
  const [crossUniversity, setCrossUniversity] = useState(false);
  const [images, setImages] = useState(editItem?.images || []);
  const [universities, setUniversities] = useState([]);
  const [selectedUniversity, setSelectedUniversity] = useState(null); // null => Public / General
  const [uniPickerVisible, setUniPickerVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const loadUniversitiesAndDefault = async () => {
      try {
        const [uniRes, userStr, catNames] = await Promise.all([
          axios.get(UNIVERSITY_URL),
          AsyncStorage.getItem('userData'),
          fetchActiveCategoryNames({ includeAll: false }),
        ]);
        setCategories(catNames);
        if (!editItem?.category && catNames.length > 0 && !catNames.includes(category)) {
          setCategory(catNames[0]);
        }
        const list = uniRes.data || [];
        setUniversities(list);

        const user = userStr ? JSON.parse(userStr) : null;
        const defaultUniId = editItem
          ? (editItem.universityId?._id || editItem.universityId || null)
          : (user?.universityId?._id || user?.universityId || null);

        if (defaultUniId) {
          const matched = list.find(u => String(u._id) === String(defaultUniId));
          if (matched) setSelectedUniversity(matched);
        }
      } catch (err) {
        console.log('Load universities error:', err.message);
      }
    };
    loadUniversitiesAndDefault();
  }, []);

  const showAlert = (heading, msg, onOk) => {
    if (Platform.OS === 'web') {
      window.alert(`${heading}\n\n${msg}`);
      if (onOk) onOk();
    } else {
      Alert.alert(heading, msg, onOk ? [{ text: 'OK', onPress: onOk }] : undefined);
    }
  };

  const addPhoto = async () => {
    if (images.length >= 4) {
      setErrorMsg('Maximum 4 photos allowed per report.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true, aspect: [4, 3], quality: 0.5, base64: true,
    });
    if (!result.canceled && result.assets?.[0]) {
      const a = result.assets[0];
      const dataUri = a.base64 ? `data:image/jpeg;base64,${a.base64}` : a.uri;
      setImages(prev => [...prev, dataUri].slice(0, 4));
    }
  };

  const removePhoto = (idx) => {
    setImages(prev => prev.filter((_, i) => i !== idx));
  };

  const addCustomQuestion = () => {
    if (customQuestions.length >= 10) return;
    setCustomQuestions(prev => [...prev, { question: '', expectedAnswer: '' }]);
  };

  const updateCustomQuestion = (idx, field, value) => {
    setCustomQuestions(prev => prev.map((q, i) => (i === idx ? { ...q, [field]: value } : q)));
  };

  const removeCustomQuestion = (idx) => {
    setCustomQuestions(prev => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async () => {
    setErrorMsg('');
    if (!title.trim() || !description.trim() || !location.trim() || !date.trim()) {
      setErrorMsg('Please fill in all required fields.');
      return;
    }

    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const headers = { Authorization: `Bearer ${token}` };
      const validCustomQuestions = customQuestions
        .filter(q => q.question.trim() && q.expectedAnswer.trim())
        .map(q => ({ question: q.question.trim(), expectedAnswer: q.expectedAnswer.trim() }));

      const payload = {
        title: title.trim(),
        description: description.trim(),
        privateDetails: privateDetails.trim(),
        customQuestions: validCustomQuestions,
        category,
        city: city.trim() || 'Islamabad',
        color: color.trim(),
        brand: brand.trim(),
        location: location.trim(),
        date: new Date(date),
        type,
        urgent,
        crossUniversity,
        universityId: selectedUniversity ? selectedUniversity._id : 'public',
        qrCodeId: qrCodeId.trim() || undefined,
        images,
      };

      if (isEdit) {
        await axios.put(`${API_BASE}/items/${editItem._id}`, payload, { headers });
        showAlert('Updated', 'Your item report has been updated!', () => navigation.goBack());
      } else {
        const res = await axios.post(`${API_BASE}/items`, payload, { headers });
        const matchesFound = res.data.matchesFound || 0;
        showAlert('Item Reported', res.data.message || 'Item reported successfully!', () => {
          if (matchesFound > 0) navigation.replace('Matches');
          else navigation.goBack();
        });
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Failed to save item report.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction onPress={() => navigation.goBack()} color={palette.text} />
        <Appbar.Content
          title={isEdit ? 'Edit Item Report' : isLost ? 'Report Lost Item' : 'Report Found Item'}
          titleStyle={{ color: palette.text, fontWeight: '700' }}
        />
      </Appbar.Header>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.container}>
          <Surface style={styles.card} elevation={2}>
            {/* Multi-Photo Upload (up to 4) */}
            <Text variant="labelMedium" style={styles.label}>Photos ({images.length}/4) — Improves AI Matching</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
              {images.map((uri, idx) => (
                <View key={idx} style={styles.photoThumbWrap}>
                  <Image source={{ uri }} style={styles.photoThumb} />
                  <IconButton
                    icon="close-circle"
                    size={20}
                    iconColor={palette.danger}
                    style={styles.removePhotoBtn}
                    onPress={() => removePhoto(idx)}
                  />
                </View>
              ))}
              {images.length < 4 && (
                <TouchableOpacity style={styles.addPhotoBox} onPress={addPhoto}>
                  <IconButton icon="camera-plus-outline" iconColor={palette.primary} size={28} />
                  <Text variant="labelSmall" style={{ color: palette.primary }}>Add Photo</Text>
                </TouchableOpacity>
              )}
            </ScrollView>

            <TextInput
              mode="outlined"
              label="Item Title *"
              placeholder="e.g., Lenovo ThinkPad T740"
              value={title}
              onChangeText={setTitle}
              style={styles.input}
              outlineColor={palette.border}
            />

            <Text variant="labelMedium" style={styles.label}>Category *</Text>
            <View style={styles.chipsWrap}>
              {categories.map((cat) => (
                <Chip key={cat} selected={category === cat} onPress={() => setCategory(cat)} style={styles.chip}>
                  {cat}
                </Chip>
              ))}
            </View>

            <Text variant="labelMedium" style={styles.label}>University / Scope</Text>
            <Button
              mode="outlined"
              icon={selectedUniversity ? 'school-outline' : 'earth'}
              contentStyle={{ justifyContent: 'flex-start', height: 48 }}
              onPress={() => setUniPickerVisible(true)}
              style={{ borderColor: palette.border, borderRadius: 12, marginBottom: spacing.sm }}
            >
              {selectedUniversity ? selectedUniversity.name : 'Public / General (No Specific University)'}
            </Button>

            <Text variant="labelMedium" style={styles.label}>Quick Campus Zone</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.sm }}>
              {CAMPUS_ZONES.map((zone) => (
                <Chip
                  key={zone}
                  compact
                  selected={location.toLowerCase().includes(zone.toLowerCase())}
                  onPress={() => setLocation(zone)}
                  style={styles.chip}
                >
                  {zone}
                </Chip>
              ))}
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <TextInput
                mode="outlined"
                label="City"
                placeholder="Islamabad"
                value={city}
                onChangeText={setCity}
                style={[styles.input, { flex: 1 }]}
                outlineColor={palette.border}
              />
              <TextInput
                mode="outlined"
                label="Color"
                placeholder="e.g., Black"
                value={color}
                onChangeText={setColor}
                style={[styles.input, { flex: 1 }]}
                outlineColor={palette.border}
              />
            </View>

            <TextInput
              mode="outlined"
              label="Brand / Model (Optional)"
              placeholder="e.g., Apple, Lenovo, Samsung"
              value={brand}
              onChangeText={setBrand}
              style={styles.input}
              outlineColor={palette.border}
            />

            <TextInput
              mode="outlined"
              label={isLost ? 'Exact Location Lost At *' : 'Exact Location Found At *'}
              placeholder="e.g., Library 2nd Floor, Table 4"
              value={location}
              onChangeText={setLocation}
              left={<TextInput.Icon icon="map-marker-outline" />}
              style={styles.input}
              outlineColor={palette.border}
            />

            <TextInput
              mode="outlined"
              label="Date (YYYY-MM-DD) *"
              value={date}
              onChangeText={setDate}
              left={<TextInput.Icon icon="calendar-outline" />}
              style={styles.input}
              outlineColor={palette.border}
            />

            <TextInput
              mode="outlined"
              label="Public Description *"
              placeholder="General appearance, brand, color..."
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              style={styles.input}
              outlineColor={palette.border}
            />

            {/* Anti-Fraud Private Verification Details for Found Items */}
            {!isLost && (
              <TextInput
                mode="outlined"
                label="Private Verification Details (Hidden from Public)"
                placeholder="e.g., Lock screen wallpaper, inside wallet contents, serial/engraving..."
                value={privateDetails}
                onChangeText={setPrivateDetails}
                multiline
                numberOfLines={2}
                left={<TextInput.Icon icon="eye-off-outline" color={palette.secondary} />}
                style={styles.input}
                outlineColor={palette.secondary}
              />
            )}

            {/* Multi-Question AI Verification Builder */}
            <View style={styles.qBuilderBox}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <Text variant="titleSmall" style={{ color: palette.text, fontWeight: '700' }}>
                  AI Verification Questions (Hidden Answers)
                </Text>
                <Button mode="text" compact icon="plus" onPress={addCustomQuestion} disabled={customQuestions.length >= 10}>
                  Add Question
                </Button>
              </View>
              <Text variant="bodySmall" style={{ color: palette.textMuted, marginBottom: spacing.sm }}>
                Add multiple questions only the authentic {isLost ? 'finder' : 'owner'} can answer. Our AI will score and rank all user responses to find the best authentic match.
              </Text>

              {customQuestions.map((q, idx) => (
                <Surface key={idx} style={styles.qCard} elevation={1}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text variant="labelMedium" style={{ color: palette.secondary, fontWeight: '700' }}>
                      Question #{idx + 1}
                    </Text>
                    {customQuestions.length > 1 && (
                      <IconButton icon="delete-outline" size={18} iconColor={palette.danger} onPress={() => removeCustomQuestion(idx)} style={{ margin: 0 }} />
                    )}
                  </View>
                  <TextInput
                    mode="outlined"
                    dense
                    label="Question for Claimants / Finders"
                    placeholder="e.g., What sticker or wallpaper is on this item?"
                    value={q.question}
                    onChangeText={(v) => updateCustomQuestion(idx, 'question', v)}
                    style={styles.input}
                    outlineColor={palette.border}
                  />
                  <TextInput
                    mode="outlined"
                    dense
                    label="Expected Authentic Answer (Hidden from Public)"
                    placeholder="e.g., Blue mountain wallpaper / SZABIST CS sticker"
                    value={q.expectedAnswer}
                    onChangeText={(v) => updateCustomQuestion(idx, 'expectedAnswer', v)}
                    left={<TextInput.Icon icon="eye-off-outline" color={palette.secondary} />}
                    style={[styles.input, { marginBottom: 0 }]}
                    outlineColor={palette.secondary}
                  />
                </Surface>
              ))}
            </View>

            <TextInput
              mode="outlined"
              label="QR Tracking Code (Optional)"
              placeholder="SMUIRS-XXXXXXXX"
              value={qrCodeId}
              onChangeText={setQrCodeId}
              autoCapitalize="characters"
              left={<TextInput.Icon icon="qrcode" />}
              style={styles.input}
              outlineColor={palette.border}
            />

            {/* Switches */}
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text variant="bodyMedium" style={{ color: palette.text, fontWeight: '600' }}>Mark as Urgent</Text>
                <Text variant="bodySmall" style={{ color: palette.textMuted }}>Highlight critical items (ID card, laptop, phone)</Text>
              </View>
              <Switch value={urgent} onValueChange={setUrgent} color={palette.danger} />
            </View>

            {!isEdit && (
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyMedium" style={{ color: palette.text, fontWeight: '600' }}>Cross-University AI Match</Text>
                  <Text variant="bodySmall" style={{ color: palette.textMuted }}>Search partner campuses (SZABIST, NUML, AIR)</Text>
                </View>
                <Switch value={crossUniversity} onValueChange={setCrossUniversity} color={palette.secondary} />
              </View>
            )}

            {errorMsg ? <HelperText type="error" visible>{errorMsg}</HelperText> : null}

            <Button
              mode="contained"
              icon={isEdit ? 'content-save-outline' : 'auto-fix'}
              buttonColor={isLost ? palette.danger : palette.secondary}
              textColor="#FFFFFF"
              onPress={handleSubmit}
              loading={loading}
              disabled={loading}
              contentStyle={{ height: 48 }}
              style={{ marginTop: spacing.sm, borderRadius: 12 }}
            >
              {isEdit ? 'Save Changes' : 'Submit Report & Run AI Match'}
            </Button>
          </Surface>
        </View>
      </ScrollView>

      <Portal>
        <Modal visible={uniPickerVisible} onDismiss={() => setUniPickerVisible(false)} contentContainerStyle={styles.modalBox}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text variant="titleMedium" style={{ color: palette.text, fontWeight: '700' }}>Select University</Text>
            <IconButton icon="close" size={20} onPress={() => setUniPickerVisible(false)} />
          </View>
          <Divider style={{ marginBottom: spacing.sm }} />
          <List.Item
            title="Public / General"
            description="Not limited to a specific university"
            left={(p) => <List.Icon {...p} icon="earth" color={palette.secondary} />}
            right={(p) => (!selectedUniversity ? <List.Icon {...p} icon="check-circle" color={palette.secondary} /> : null)}
            onPress={() => { setSelectedUniversity(null); setUniPickerVisible(false); }}
          />
          <Divider />
          {universities.map((u) => (
            <List.Item
              key={u._id}
              title={u.name}
              description={`@${u.domain} • ${u.city}`}
              left={(p) => <List.Icon {...p} icon="school" color={palette.primary} />}
              right={(p) => (selectedUniversity?._id === u._id ? <List.Icon {...p} icon="check-circle" color={palette.secondary} /> : null)}
              onPress={() => { setSelectedUniversity(u); setUniPickerVisible(false); }}
            />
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
  card: { backgroundColor: palette.surface, borderRadius: 20, padding: spacing.lg, borderWidth: 1, borderColor: palette.border },
  photoThumbWrap: { position: 'relative', marginRight: spacing.sm },
  photoThumb: { width: 100, height: 100, borderRadius: 12 },
  removePhotoBtn: { position: 'absolute', top: -8, right: -8, margin: 0, backgroundColor: palette.surface },
  addPhotoBox: {
    width: 100, height: 100, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed',
    borderColor: palette.primary, backgroundColor: palette.surfaceAlt, justifyContent: 'center', alignItems: 'center',
  },
  input: { marginBottom: spacing.sm, backgroundColor: palette.surfaceAlt },
  label: { color: palette.textMuted, marginBottom: spacing.xs, marginTop: 4 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.sm },
  chip: { marginRight: 6, marginBottom: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.sm },
  qBuilderBox: { marginTop: spacing.xs, marginBottom: spacing.md },
  qCard: {
    backgroundColor: palette.surfaceAlt, borderRadius: 14, padding: spacing.sm + 2,
    marginBottom: spacing.sm, borderWidth: 1, borderColor: palette.border,
  },
  modalBox: {
    backgroundColor: palette.surface, margin: spacing.md, padding: spacing.lg,
    borderRadius: 20, maxWidth: 440, width: '92%', alignSelf: 'center', borderWidth: 1, borderColor: palette.border,
  },
});
