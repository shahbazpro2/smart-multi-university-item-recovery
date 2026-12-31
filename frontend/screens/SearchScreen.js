import React, { useState, useEffect } from 'react';
import { View, StyleSheet, FlatList, Image, Platform, Alert, ScrollView } from 'react-native';
import {
  Appbar, Searchbar, SegmentedButtons, Card, Text, Chip, Switch,
  ActivityIndicator, Portal, Modal, TextInput, Button, IconButton, Divider,
} from 'react-native-paper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import axios from 'axios';
import { API_BASE, UNIVERSITY_URL } from '../config';
import { palette, spacing, softShadow } from '../theme';
import { DEFAULT_CATEGORY_NAMES, fetchActiveCategoryNames } from '../services/categories';

export default function SearchScreen({ navigation }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [locationFilter, setLocationFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [crossUniversity, setCrossUniversity] = useState(false);
  const [universities, setUniversities] = useState([]);
  const [selectedUniFilter, setSelectedUniFilter] = useState('default'); // 'default' | 'all' | 'public' | uni._id
  const [userAccountType, setUserAccountType] = useState('university');
  const [includeRecovered, setIncludeRecovered] = useState(false);
  const [visualMode, setVisualMode] = useState(false);
  const [showFilterModal, setShowFilterModal] = useState(false);

  const [categories, setCategories] = useState(['All', ...DEFAULT_CATEGORY_NAMES]);

  useEffect(() => {
    const loadMeta = async () => {
      try {
        const [uniRes, userStr, catNames] = await Promise.all([
          axios.get(UNIVERSITY_URL).catch(() => ({ data: [] })),
          AsyncStorage.getItem('userData'),
          fetchActiveCategoryNames({ includeAll: true }),
        ]);
        setUniversities(uniRes.data || []);
        setCategories(catNames);
        if (userStr) {
          const u = JSON.parse(userStr);
          setUserAccountType(u.accountType || (u.universityId ? 'university' : 'public'));
        }
      } catch (err) {}
    };
    loadMeta();
  }, []);

  const showAlert = (title, msg) => {
    if (Platform.OS === 'web') window.alert(`${title}\n\n${msg}`);
    else Alert.alert(title, msg);
  };

  const fetchItems = async () => {
    setLoading(true);
    setVisualMode(false);
    try {
      const token = await AsyncStorage.getItem('userToken');
      let q = `?includeRecovered=${includeRecovered}&crossUniversity=${crossUniversity || selectedUniFilter === 'all'}&`;
      if (selectedUniFilter !== 'default' && selectedUniFilter !== 'all') {
        q += `universityId=${encodeURIComponent(selectedUniFilter)}&`;
      }
      if (searchQuery.trim()) q += `query=${encodeURIComponent(searchQuery.trim())}&`;
      if (typeFilter) q += `type=${typeFilter}&`;
      if (categoryFilter && categoryFilter !== 'All') q += `category=${encodeURIComponent(categoryFilter)}&`;
      if (locationFilter.trim()) q += `location=${encodeURIComponent(locationFilter.trim())}&`;
      if (dateFrom.trim()) q += `dateFrom=${encodeURIComponent(dateFrom.trim())}&`;
      if (dateTo.trim()) q += `dateTo=${encodeURIComponent(dateTo.trim())}&`;
      if (sortBy) q += `sortBy=${sortBy}&`;

      const res = await axios.get(`${API_BASE}/items${q}`, { headers: { Authorization: `Bearer ${token}` } });
      setItems(res.data || []);
    } catch (err) {
      if (err.response?.status === 401) {
        await AsyncStorage.multiRemove(['userToken', 'userData']);
        navigation.replace('Login');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchItems(); }, [typeFilter, categoryFilter, sortBy, crossUniversity, includeRecovered, selectedUniFilter]);
  useEffect(() => {
    const unsub = navigation.addListener('focus', fetchItems);
    return unsub;
  }, [navigation]);

  // Visual Search ("Search by Photo")
  const handleVisualSearch = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true, aspect: [4, 3], quality: 0.5, base64: true,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const image = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;

    setLoading(true);
    setVisualMode(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.post(
        `${API_BASE}/items/visual-search`,
        { image, type: typeFilter || undefined, crossUniversity },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setItems(res.data.items || []);
    } catch (err) {
      showAlert('Visual Search Error', err.response?.data?.error || 'Could not run visual search.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSearch = async () => {
    const kw = searchQuery.trim();
    if (!kw) {
      showAlert('Enter Keyword', 'Type a keyword in the search bar first to save an automatic alert.');
      return;
    }
    try {
      const token = await AsyncStorage.getItem('userToken');
      const res = await axios.post(
        `${API_BASE}/saved-searches`,
        { keyword: kw, category: categoryFilter, type: typeFilter, location: locationFilter, crossUniversity },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      showAlert('Alert Saved', res.data.message);
    } catch (err) {
      showAlert('Error', err.response?.data?.error || 'Failed to save search alert.');
    }
  };

  const clearFilters = () => {
    setCategoryFilter('All');
    setLocationFilter('');
    setDateFrom('');
    setDateTo('');
    setSortBy('newest');
    setCrossUniversity(false);
    setIncludeRecovered(false);
    setShowFilterModal(false);
  };

  const renderItem = ({ item }) => (
    <Card
      style={styles.card}
      mode="elevated"
      onPress={() => navigation.navigate('ItemDetail', { itemId: item._id, item })}
    >
      <Card.Content style={styles.cardRow}>
        {item.images?.[0] ? (
          <Image source={{ uri: item.images[0] }} style={styles.thumb} />
        ) : (
          <View style={[styles.thumb, styles.thumbEmpty]}>
            <IconButton icon="image-outline" iconColor={palette.textMuted} size={26} />
          </View>
        )}
        <View style={{ flex: 1, marginLeft: spacing.md }}>
          <View style={styles.cardTopRow}>
            <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
              <Chip
                compact
                style={{ backgroundColor: item.type === 'lost' ? palette.dangerSoft : palette.successSoft }}
                textStyle={{ color: item.type === 'lost' ? palette.danger : palette.success, fontSize: 10, fontWeight: '800' }}
              >
                {item.type.toUpperCase()}
              </Chip>
              {item.urgent && (
                <Chip compact style={{ backgroundColor: palette.warningSoft }} textStyle={{ color: palette.warning, fontSize: 10, fontWeight: '800' }}>
                  URGENT
                </Chip>
              )}
              {item.visualSimilarity ? (
                <Chip compact style={{ backgroundColor: palette.secondarySoft }} textStyle={{ color: palette.secondary, fontSize: 10, fontWeight: '800' }}>
                  {Math.round(item.visualSimilarity * 100)}% VISUAL
                </Chip>
              ) : null}
            </View>
            <Text variant="labelSmall" style={{ color: palette.textMuted }}>
              {new Date(item.date).toLocaleDateString()}
            </Text>
          </View>
          <Text variant="titleMedium" style={{ color: palette.text, fontWeight: '700', marginTop: 4 }} numberOfLines={1}>
            {item.title}
          </Text>
          <Text variant="bodySmall" style={{ color: palette.textMuted, marginTop: 2 }} numberOfLines={1}>
            {item.category} • {item.location}
          </Text>
          <Text variant="bodySmall" style={{ color: palette.textMuted, opacity: 0.85, marginTop: 4 }} numberOfLines={2}>
            {item.description}
          </Text>
        </View>
      </Card.Content>
    </Card>
  );

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction onPress={() => navigation.goBack()} color={palette.text} />
        <Appbar.Content title="Smart Search" titleStyle={{ color: palette.text, fontWeight: '700' }} />
        <Appbar.Action icon="camera-outline" color={palette.secondary} onPress={handleVisualSearch} />
        <Appbar.Action icon="bell-plus-outline" color={palette.warning} onPress={handleSaveSearch} />
        <Appbar.Action icon="tune-variant" color={palette.primary} onPress={() => setShowFilterModal(true)} />
      </Appbar.Header>

      <View style={styles.controls}>
        <Searchbar
          placeholder="Search keywords, brand, or tap camera for Visual Search..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          onSubmitEditing={fetchItems}
          onIconPress={fetchItems}
          style={styles.searchbar}
          inputStyle={{ color: palette.text }}
        />

        <SegmentedButtons
          value={typeFilter}
          onValueChange={setTypeFilter}
          buttons={[
            { value: '', label: 'All' },
            { value: 'lost', label: 'Lost' },
            { value: 'found', label: 'Found' },
          ]}
          style={{ marginTop: spacing.sm }}
        />

        <View style={styles.quickToggles}>
          <Chip
            compact
            icon={userAccountType === 'university' ? 'school-outline' : 'earth'}
            selected={selectedUniFilter === 'default' && !crossUniversity}
            onPress={() => { setSelectedUniFilter('default'); setCrossUniversity(false); }}
            style={{ backgroundColor: selectedUniFilter === 'default' && !crossUniversity ? palette.primarySoft : palette.surface }}
          >
            {userAccountType === 'university' ? 'My University' : 'All / Public'}
          </Chip>
          <Chip
            compact
            icon="earth"
            selected={crossUniversity || selectedUniFilter === 'all'}
            onPress={() => { setCrossUniversity(!crossUniversity); setSelectedUniFilter('default'); }}
            style={{ backgroundColor: crossUniversity ? palette.secondarySoft : palette.surface }}
          >
            All Campuses
          </Chip>
          <Chip
            compact
            icon="check-all"
            selected={includeRecovered}
            onPress={() => setIncludeRecovered(!includeRecovered)}
            style={{ backgroundColor: includeRecovered ? palette.primarySoft : palette.surface }}
          >
            Include Recovered
          </Chip>
          {visualMode && (
            <Chip compact icon="close" onPress={fetchItems} style={{ backgroundColor: palette.dangerSoft }}>
              Clear Photo Search
            </Chip>
          )}
        </View>

        {universities.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }} contentContainerStyle={{ gap: 6 }}>
            <Chip
              compact
              selected={selectedUniFilter === 'public'}
              selectedColor={palette.primary}
              onPress={() => { setSelectedUniFilter('public'); setCrossUniversity(true); }}
              style={{
                backgroundColor: selectedUniFilter === 'public' ? palette.primarySoft : palette.surface,
                borderWidth: 1,
                borderColor: selectedUniFilter === 'public' ? palette.primary : palette.border,
              }}
              textStyle={{ color: selectedUniFilter === 'public' ? palette.onPrimarySoft : palette.textMuted }}
            >
              Public Only
            </Chip>
            {universities.map((u) => {
              const active = selectedUniFilter === u._id;
              return (
                <Chip
                  key={u._id}
                  compact
                  selected={active}
                  selectedColor={palette.primary}
                  onPress={() => { setSelectedUniFilter(u._id); setCrossUniversity(true); }}
                  style={{
                    backgroundColor: active ? palette.primarySoft : palette.surface,
                    borderWidth: 1,
                    borderColor: active ? palette.primary : palette.border,
                  }}
                  textStyle={{ color: active ? palette.onPrimarySoft : palette.textMuted }}
                >
                  {u.name.split(' ')[0]}
                </Chip>
              );
            })}
          </ScrollView>
        )}
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={palette.primary} style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item._id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              <IconButton icon="magnify-close" size={48} iconColor={palette.textMuted} />
              <Text variant="titleMedium" style={{ color: palette.text }}>No matching items found</Text>
              <Text variant="bodySmall" style={{ color: palette.textMuted, marginTop: 4, textAlign: 'center' }}>
                Try enabling "All Universities" or tap the bell icon above to save a search alert!
              </Text>
            </View>
          }
        />
      )}

      <Portal>
        <Modal visible={showFilterModal} onDismiss={() => setShowFilterModal(false)} contentContainerStyle={styles.modalBox}>
          <ScrollView>
            <View style={styles.modalHeader}>
              <Text variant="titleMedium" style={{ color: palette.text, fontWeight: '700' }}>Filters & Sorting</Text>
              <IconButton icon="close" size={20} onPress={() => setShowFilterModal(false)} />
            </View>
            <Divider style={{ marginBottom: spacing.md }} />

            <Text variant="labelMedium" style={styles.label}>Category</Text>
            <View style={styles.chipsWrap}>
              {categories.map((cat) => (
                <Chip key={cat} selected={categoryFilter === cat} onPress={() => setCategoryFilter(cat)} style={{ marginRight: 6, marginBottom: 6 }}>
                  {cat}
                </Chip>
              ))}
            </View>

            <TextInput mode="outlined" dense label="Campus Location" placeholder="e.g. Library, Cafeteria" value={locationFilter} onChangeText={setLocationFilter} style={styles.input} />

            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <TextInput mode="outlined" dense label="Date From" placeholder="YYYY-MM-DD" value={dateFrom} onChangeText={setDateFrom} style={[styles.input, { flex: 1 }]} />
              <TextInput mode="outlined" dense label="Date To" placeholder="YYYY-MM-DD" value={dateTo} onChangeText={setDateTo} style={[styles.input, { flex: 1 }]} />
            </View>

            <Text variant="labelMedium" style={styles.label}>Sort By</Text>
            <SegmentedButtons
              value={sortBy}
              onValueChange={setSortBy}
              buttons={[
                { value: 'newest', label: 'Newest' },
                { value: 'oldest', label: 'Oldest' },
                { value: 'date', label: 'Event Date' },
              ]}
              style={{ marginBottom: spacing.md }}
            />

            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button mode="outlined" onPress={clearFilters} style={{ flex: 1 }}>Reset</Button>
              <Button mode="contained" onPress={() => { setShowFilterModal(false); fetchItems(); }} style={{ flex: 2 }}>
                Apply Filters
              </Button>
            </View>
          </ScrollView>
        </Modal>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg, height: Platform.OS === 'web' ? '100vh' : '100%' },
  appbar: { backgroundColor: palette.surface, borderBottomWidth: 1, borderBottomColor: palette.border },
  controls: { padding: spacing.md, maxWidth: 680, width: '100%', alignSelf: 'center' },
  searchbar: { backgroundColor: palette.surface, borderRadius: 28, ...softShadow },
  quickToggles: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.sm },
  list: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl, maxWidth: 680, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: palette.surface, borderRadius: 22, marginBottom: spacing.sm + 2, ...softShadow },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  thumb: { width: 82, height: 82, borderRadius: 12 },
  thumbEmpty: { backgroundColor: palette.surfaceAlt, justifyContent: 'center', alignItems: 'center' },
  empty: { alignItems: 'center', marginTop: 64, paddingHorizontal: spacing.lg },
  modalBox: {
    backgroundColor: palette.surface, margin: spacing.md, padding: spacing.lg,
    borderRadius: 20, maxWidth: 480, width: '92%', alignSelf: 'center', borderWidth: 1, borderColor: palette.border,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { color: palette.textMuted, marginBottom: spacing.xs, marginTop: spacing.xs },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.sm },
  input: { marginBottom: spacing.sm, backgroundColor: palette.surfaceAlt },
});
