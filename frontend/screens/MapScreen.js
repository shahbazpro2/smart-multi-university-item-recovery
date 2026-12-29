import React, { useState, useEffect, useMemo } from 'react';
import { View, StyleSheet, ScrollView, Image, Platform } from 'react-native';
import { Appbar, Surface, Text, Chip, Button, ActivityIndicator, Portal, Modal } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { API_BASE } from '../config';
import { palette, spacing, softShadow } from '../theme';
import BottomNav from '../components/BottomNav';
import LeafletMapView from '../components/LeafletMapView';
import { formatRelativeDate } from '../components/ItemCard';

const CITIES = ['All', 'Islamabad', 'Rawalpindi', 'Lahore', 'Karachi', 'Faisalabad', 'Multan', 'Peshawar'];
const RADII = ['5 km', '15 km', '25 km', 'All'];

const CITY_COORDS = {
  All: [33.6844, 73.0479, 12],
  Islamabad: [33.6844, 73.0479, 12],
  Rawalpindi: [33.5973, 73.0479, 12],
  Lahore: [31.5204, 74.3587, 12],
  Karachi: [24.8607, 67.0011, 12],
  Faisalabad: [31.4504, 73.1350, 12],
  Multan: [30.1575, 71.5249, 12],
  Peshawar: [34.0151, 71.5249, 12],
};

function getItemCoords(item, index) {
  if (typeof item?.coords?.lat === 'number' && typeof item?.coords?.lng === 'number') {
    return [item.coords.lat, item.coords.lng];
  }
  const cityKey = item?.city && CITY_COORDS[item.city] ? item.city : 'Islamabad';
  const base = CITY_COORDS[cityKey] || CITY_COORDS.Islamabad;
  const hash = String(item?._id || index)
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const angle = ((hash * 47) % 360) * (Math.PI / 180);
  const dist = 0.008 + ((hash * 13) % 18) * 0.0018;
  return [base[0] + Math.cos(angle) * dist, base[1] + Math.sin(angle) * dist];
}

function buildLeafletHtml({ items, selectedId, selectedCity, selectedRadius }) {
  const centerInfo = CITY_COORDS[selectedCity] || CITY_COORDS.All;
  const radiusKm = selectedRadius === 'All' ? null : parseInt(selectedRadius, 10);

  const markerData = items.map((item, idx) => {
    const [lat, lng] = getItemCoords(item, idx);
    return {
      id: item._id,
      title: String(item.title || 'Item').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
      location: String(item.location || item.city || 'Campus').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
      type: item.type || 'lost',
      lat,
      lng,
      isSelected: item._id === selectedId,
    };
  });

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #E8F0FC; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    .pin-wrap {
      display: flex; align-items: center; justify-content: center;
      width: 32px; height: 32px; border-radius: 50%;
      color: #fff; font-weight: 800; font-size: 13px;
      border: 2.5px solid #ffffff;
      box-shadow: 0 3px 10px rgba(15, 23, 42, 0.32);
      transition: transform 0.15s ease;
    }
    .pin-selected {
      transform: scale(1.24);
      box-shadow: 0 0 0 5px rgba(11, 87, 208, 0.28), 0 4px 12px rgba(15, 23, 42, 0.38);
    }
    .pin-lost { background: #C5221F; }
    .pin-found { background: #137333; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    const centerLat = ${centerInfo[0]};
    const centerLng = ${centerInfo[1]};
    const defaultZoom = ${centerInfo[2]};
    const radiusKm = ${radiusKm ? radiusKm : 'null'};
    const markers = ${JSON.stringify(markerData)};

    const map = L.map('map', {
      center: [centerLat, centerLng],
      zoom: defaultZoom,
      minZoom: 5,
      maxZoom: 19,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);

    if (radiusKm) {
      L.circle([centerLat, centerLng], {
        radius: radiusKm * 1000,
        color: '#0B57D0',
        weight: 1.5,
        fillColor: '#0B57D0',
        fillOpacity: 0.06,
        dashArray: '6, 6'
      }).addTo(map);
    }

    const bounds = L.latLngBounds([]);

    markers.forEach((m) => {
      bounds.extend([m.lat, m.lng]);
      const icon = L.divIcon({
        className: 'custom-pin',
        html: '<div class="pin-wrap ' + (m.type === 'lost' ? 'pin-lost' : 'pin-found') + (m.isSelected ? ' pin-selected' : '') + '">' + (m.type === 'lost' ? '!' : '✓') + '</div>',
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });

      const marker = L.marker([m.lat, m.lng], { icon }).addTo(map);
      marker.bindTooltip(
        '<b>' + m.title + '</b><br/><span style="color:#5F6368;font-size:11px;">' + m.location + '</span>',
        { direction: 'top', offset: [0, -14] }
      );
      marker.on('click', () => {
        const payload = JSON.stringify({ type: 'selectItem', id: m.id });
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(payload);
        } else if (window.parent && window.parent.postMessage) {
          window.parent.postMessage(payload, '*');
        }
      });
    });

    if (markers.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    } else if (markers.length === 1) {
      map.setView([markers[0].lat, markers[0].lng], 14);
    }
  </script>
</body>
</html>`;
}

export default function MapScreen({ navigation }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCity, setSelectedCity] = useState('All');
  const [selectedRadius, setSelectedRadius] = useState('25 km');
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'lost' | 'found'
  const [selectedItem, setSelectedItem] = useState(null);
  const [postModal, setPostModal] = useState(false);

  const fetchItems = async () => {
    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      let q = '?crossUniversity=true&includeRecovered=false&';
      if (selectedCity !== 'All') q += `city=${encodeURIComponent(selectedCity)}&`;
      if (typeFilter !== 'all') q += `type=${typeFilter}&`;

      const res = await axios.get(`${API_BASE}/items${q}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const list = res.data || [];
      setItems(list);
      if (list.length > 0) setSelectedItem(list[0]);
      else setSelectedItem(null);
    } catch (err) {
      console.log('Map fetch error:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, [selectedCity, typeFilter]);

  const handleSelectItemById = (id) => {
    const found = items.find((i) => i._id === id);
    if (found) setSelectedItem(found);
  };

  const mapHtml = useMemo(
    () =>
      buildLeafletHtml({
        items: items.slice(0, 40),
        selectedId: selectedItem?._id,
        selectedCity,
        selectedRadius,
      }),
    [items, selectedItem?._id, selectedCity, selectedRadius]
  );

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.Content
          title="Campus & City Map"
          subtitle={`${items.length} active item(s) • ${selectedCity === 'All' ? 'All Pakistan Campuses' : selectedCity} (${selectedRadius})`}
          titleStyle={{ color: palette.text, fontWeight: '800', fontSize: 18 }}
          subtitleStyle={{ color: palette.textMuted, fontSize: 11 }}
        />
        <Appbar.Action icon="refresh" color={palette.primary} onPress={fetchItems} />
      </Appbar.Header>

      {/* City & Type Filters */}
      <View style={styles.filtersWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: spacing.md }}>
          {CITIES.map((c) => {
            const active = selectedCity === c;
            return (
              <Chip
                key={c}
                compact
                icon={c === 'All' ? 'earth' : 'map-marker-outline'}
                selected={active}
                selectedColor={palette.primary}
                onPress={() => setSelectedCity(c)}
                style={{
                  backgroundColor: active ? palette.primarySoft : palette.surface,
                  borderWidth: 1,
                  borderColor: active ? palette.primary : '#D8E0EB',
                }}
                textStyle={{ color: active ? palette.onPrimarySoft : palette.textMuted, fontWeight: active ? '700' : '500' }}
              >
                {c}
              </Chip>
            );
          })}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }} contentContainerStyle={{ gap: 6, paddingHorizontal: spacing.md }}>
          {[
            { id: 'all', label: 'All Pins' },
            { id: 'lost', label: 'Lost Only' },
            { id: 'found', label: 'Found Only' },
          ].map((t) => {
            const active = typeFilter === t.id;
            return (
              <Chip
                key={t.id}
                compact
                selected={active}
                selectedColor={palette.primary}
                onPress={() => setTypeFilter(t.id)}
                style={{
                  backgroundColor: active ? palette.primarySoft : palette.surface,
                  borderWidth: 1,
                  borderColor: active ? palette.primary : '#D8E0EB',
                }}
                textStyle={{ color: active ? palette.onPrimarySoft : palette.textMuted, fontWeight: active ? '700' : '500' }}
              >
                {t.label}
              </Chip>
            );
          })}
          {RADII.map((r) => {
            const active = selectedRadius === r;
            return (
              <Chip
                key={r}
                compact
                icon="radar"
                selected={active}
                selectedColor={palette.primary}
                onPress={() => setSelectedRadius(r)}
                style={{
                  backgroundColor: active ? palette.primarySoft : palette.surface,
                  borderWidth: 1,
                  borderColor: active ? palette.primary : '#D8E0EB',
                }}
                textStyle={{ color: active ? palette.onPrimarySoft : palette.textMuted, fontWeight: active ? '700' : '500' }}
              >
                {r}
              </Chip>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} style={{ flex: 1 }}>
        <View style={styles.container}>
          {/* Real Interactive OpenStreetMap (Leaflet) */}
          <Surface style={styles.mapBox} elevation={2}>
            {loading ? (
              <View style={styles.mapLoading}>
                <ActivityIndicator size="large" color={palette.primary} />
                <Text variant="bodySmall" style={{ color: palette.textMuted, marginTop: 8 }}>
                  Loading interactive map...
                </Text>
              </View>
            ) : (
              <LeafletMapView html={mapHtml} onSelectItem={handleSelectItemById} />
            )}
          </Surface>

          {/* Selected Pin Preview Card */}
          {selectedItem ? (
            <Surface style={styles.previewCard} elevation={2}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                {selectedItem.images?.[0] ? (
                  <Image source={{ uri: selectedItem.images[0] }} style={styles.previewImg} />
                ) : (
                  <View style={[styles.previewImg, styles.previewImgEmpty]}>
                    <MaterialCommunityIcons name="map-marker" size={26} color={palette.primary} />
                  </View>
                )}
                <View style={{ flex: 1, marginLeft: spacing.md }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Chip
                      compact
                      style={{ backgroundColor: selectedItem.type === 'lost' ? palette.dangerSoft : palette.successSoft }}
                      textStyle={{ color: selectedItem.type === 'lost' ? palette.danger : palette.success, fontSize: 10, fontWeight: '800' }}
                    >
                      {selectedItem.type.toUpperCase()}
                    </Chip>
                    <Text variant="labelSmall" style={{ color: palette.textMuted }}>
                      {formatRelativeDate(selectedItem.date || selectedItem.createdAt)}
                    </Text>
                  </View>
                  <Text variant="titleMedium" style={{ color: palette.text, fontWeight: '700', marginTop: 4 }} numberOfLines={1}>
                    {selectedItem.title}
                  </Text>
                  <Text variant="bodySmall" style={{ color: palette.textMuted }} numberOfLines={1}>
                    {selectedItem.location} • {selectedItem.city || 'Islamabad'}
                  </Text>
                </View>
              </View>
              <Button
                mode="contained"
                icon="arrow-right"
                contentStyle={{ flexDirection: 'row-reverse' }}
                onPress={() => navigation.navigate('ItemDetail', { itemId: selectedItem._id, item: selectedItem })}
                style={{ marginTop: spacing.sm, borderRadius: 12 }}
              >
                Inspect Item & Actions
              </Button>
            </Surface>
          ) : (
            <Surface style={styles.previewCard} elevation={1}>
              <Text variant="bodyMedium" style={{ color: palette.textMuted, textAlign: 'center' }}>
                No items pinned for this filter. Try selecting "All" cities.
              </Text>
            </Surface>
          )}
        </View>
      </ScrollView>

      <BottomNav activeTab="Map" navigation={navigation} onOpenPost={() => setPostModal(true)} />

      <Portal>
        <Modal visible={postModal} onDismiss={() => setPostModal(false)} contentContainerStyle={styles.modalBox}>
          <Text variant="titleMedium" style={{ color: palette.text, fontWeight: '700', marginBottom: spacing.sm }}>Post an Item</Text>
          <Button mode="contained" icon="alert-circle-outline" buttonColor={palette.danger} onPress={() => { setPostModal(false); navigation.navigate('ReportItem', { type: 'lost' }); }} style={{ marginBottom: spacing.sm }}>
            Report Lost Item
          </Button>
          <Button mode="contained" icon="check-circle-outline" buttonColor={palette.success} onPress={() => { setPostModal(false); navigation.navigate('ReportItem', { type: 'found' }); }}>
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
  filtersWrap: { paddingVertical: spacing.sm, maxWidth: 680, width: '100%', alignSelf: 'center' },
  scroll: { paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
  container: { width: '100%', maxWidth: 680, alignSelf: 'center' },
  mapBox: {
    width: '100%',
    height: 360,
    borderRadius: 24,
    backgroundColor: '#E8F0FC',
    overflow: 'hidden',
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: '#D8E0EB',
    ...softShadow,
  },
  mapLoading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewCard: {
    backgroundColor: palette.surface,
    borderRadius: 22,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#D8E0EB',
    ...softShadow,
  },
  previewImg: { width: 72, height: 72, borderRadius: 12 },
  previewImgEmpty: { backgroundColor: palette.surfaceAlt, justifyContent: 'center', alignItems: 'center' },
  modalBox: {
    backgroundColor: palette.surface,
    margin: spacing.lg,
    padding: spacing.lg,
    borderRadius: 20,
    maxWidth: 360,
    width: '90%',
    alignSelf: 'center',
  },
});
