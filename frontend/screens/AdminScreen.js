import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, Alert, Platform } from 'react-native';
import {
  Appbar, Surface, Text, Chip, Button, ActivityIndicator, Searchbar,
  List, Divider, TextInput, Portal, Modal, IconButton, RadioButton, Switch,
} from 'react-native-paper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { API_BASE } from '../config';
import { palette, spacing, softShadow } from '../theme';
import AppDialog from '../components/AppDialog';

const TABS = [
  { id: 'overview', label: 'Overview', icon: 'view-dashboard-outline' },
  { id: 'users', label: 'Users', icon: 'account-group-outline' },
  { id: 'items', label: 'Items & Claims', icon: 'package-variant-closed' },
  { id: 'categories', label: 'Categories', icon: 'shape-outline' },
  { id: 'universities', label: 'Campuses', icon: 'school-outline' },
  { id: 'ai', label: 'AI Settings', icon: 'robot-outline' },
  { id: 'audit', label: 'Audit Logs', icon: 'clipboard-text-clock-outline' },
];

const GEMINI_MODELS = [
  { id: 'gemini-helium', label: 'Gemini Helium (Recommended)' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite' },
];

const ICON_PRESETS = [
  'laptop', 'bag-personal-outline', 'key-variant', 'card-account-details-outline',
  'tshirt-crew-outline', 'book-open-variant', 'watch', 'headphones', 'cellphone', 'tag-outline',
];

const ROLE_OPTIONS = [
  { id: 'student', label: 'Student', desc: 'Standard university/public user access' },
  { id: 'staff', label: 'Staff', desc: 'Campus staff & lost-and-found desk access' },
  { id: 'admin', label: 'Admin', desc: 'University administrator access' },
  { id: 'superadmin', label: 'Super Admin', desc: 'Full global multi-university control' },
];

export default function AdminScreen({ navigation }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [users, setUsers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [userSearch, setUserSearch] = useState('');

  // Category CRUD modal
  const [catModal, setCatModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [catName, setCatName] = useState('');
  const [catIcon, setCatIcon] = useState('tag-outline');
  const [savingCat, setSavingCat] = useState(false);

  // AI Settings state
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiModel, setAiModel] = useState('gemini-helium');
  const [aiHasKey, setAiHasKey] = useState(false);
  const [aiMaskedKey, setAiMaskedKey] = useState('');
  const [aiKeyInput, setAiKeyInput] = useState('');
  const [showAiKey, setShowAiKey] = useState(false);
  const [savingAi, setSavingAi] = useState(false);

  // Add University modal
  const [uniModal, setUniModal] = useState(false);
  const [uniName, setUniName] = useState('');
  const [uniDomain, setUniDomain] = useState('');
  const [uniCity, setUniCity] = useState('Islamabad');

  // Password Reset modal
  const [resetModal, setResetModal] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('password123');

  // Assign Role modal
  const [roleModal, setRoleModal] = useState(false);
  const [roleTarget, setRoleTarget] = useState(null);
  const [selectedRole, setSelectedRole] = useState('student');
  const [savingRole, setSavingRole] = useState(false);

  const [dialog, setDialog] = useState({ visible: false, tone: 'info', title: '', message: '', confirmLabel: 'OK', cancelLabel: null, onConfirm: null });
  const closeDialog = () => setDialog((d) => ({ ...d, visible: false }));

  const showAlert = (title, msg, tone) => {
    const inferredTone =
      tone ||
      (/error|fail|invalid|missing/i.test(title)
        ? 'danger'
        : /warning|suspend/i.test(title)
        ? 'warning'
        : /created|updated|saved|assigned|approved|deleted|reset|ready/i.test(title)
        ? 'success'
        : 'info');
    setDialog({
      visible: true,
      tone: inferredTone,
      title,
      message: msg,
      confirmLabel: 'OK',
      cancelLabel: null,
      onConfirm: closeDialog,
    });
  };

  const showConfirm = ({ title, message, tone = 'danger', confirmLabel = 'Confirm', onConfirm }) => {
    setDialog({
      visible: true,
      tone,
      title,
      message,
      confirmLabel,
      cancelLabel: 'Cancel',
      onConfirm: async () => {
        closeDialog();
        if (onConfirm) await onConfirm();
      },
    });
  };

  const getHeaders = async () => {
    const token = await AsyncStorage.getItem('userToken');
    return { Authorization: `Bearer ${token}` };
  };

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const headers = await getHeaders();
      const [dashRes, usersRes, catsRes, aiRes] = await Promise.all([
        axios.get(`${API_BASE}/admin/dashboard`, { headers, timeout: 15000 }),
        axios.get(`${API_BASE}/admin/users`, { headers, timeout: 15000 }),
        axios.get(`${API_BASE}/categories/all`, { headers, timeout: 15000 }).catch(() => ({ data: [] })),
        axios.get(`${API_BASE}/admin/ai-settings`, { headers, timeout: 15000 }).catch(() => ({ data: null })),
      ]);
      setData(dashRes.data);
      setUsers(usersRes.data || []);
      setCategories(catsRes.data || []);
      if (aiRes.data) {
        setAiEnabled(Boolean(aiRes.data.enableGeminiAi));
        setAiModel(aiRes.data.geminiModel || 'gemini-helium');
        setAiHasKey(Boolean(aiRes.data.hasApiKey));
        setAiMaskedKey(aiRes.data.maskedApiKey || '');
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to load admin data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const searchUsers = async () => {
    try {
      const headers = await getHeaders();
      const q = userSearch.trim() ? `?search=${encodeURIComponent(userSearch.trim())}` : '';
      const res = await axios.get(`${API_BASE}/admin/users${q}`, { headers });
      setUsers(res.data || []);
    } catch (err) {
      showAlert('Error', 'Failed to search users.');
    }
  };

  const handleToggleUserStatus = async (u) => {
    try {
      const headers = await getHeaders();
      const res = await axios.put(`${API_BASE}/admin/users/${u._id}/status`, { isActive: u.isActive === false }, { headers });
      showAlert('Updated', res.data.message);
      loadDashboard();
    } catch (err) {
      showAlert('Error', err.response?.data?.error || 'Failed to update user status.');
    }
  };

  const openRoleModal = (u) => {
    setRoleTarget(u);
    setSelectedRole(u.role || 'student');
    setRoleModal(true);
  };

  const handleAssignRole = async () => {
    if (!roleTarget || !selectedRole) return;
    setSavingRole(true);
    try {
      const headers = await getHeaders();
      const res = await axios.put(
        `${API_BASE}/admin/users/${roleTarget._id}/role`,
        { role: selectedRole },
        { headers }
      );
      setRoleModal(false);
      showAlert('Role Assigned', res.data.message);
      loadDashboard();
    } catch (err) {
      showAlert('Error', err.response?.data?.error || 'Failed to assign role.');
    } finally {
      setSavingRole(false);
    }
  };

  const handleResetPassword = async () => {
    if (!resetTarget || !newPassword.trim()) return;
    try {
      const headers = await getHeaders();
      const res = await axios.post(
        `${API_BASE}/admin/reset-password`,
        { userId: resetTarget._id, newPassword: newPassword.trim() },
        { headers }
      );
      setResetModal(false);
      showAlert('Password Reset', res.data.message);
    } catch (err) {
      showAlert('Error', err.response?.data?.error || 'Failed to reset password.');
    }
  };

  const handleDeleteItem = (itemId) => {
    showConfirm({
      title: 'Delete Item Report?',
      message: 'This will permanently remove the item report from the recovery network. This action cannot be undone.',
      tone: 'danger',
      confirmLabel: 'Delete Item',
      onConfirm: async () => {
        try {
          const headers = await getHeaders();
          await axios.delete(`${API_BASE}/admin/items/${itemId}`, { headers });
          showAlert('Deleted', 'Item report deleted.', 'success');
          loadDashboard();
        } catch (err) {
          showAlert('Error', err.response?.data?.error || 'Failed to delete item.', 'danger');
        }
      },
    });
  };

  const handleReviewClaim = async (claimId, decision) => {
    try {
      const headers = await getHeaders();
      const res = await axios.put(
        `${API_BASE}/claims/${claimId}/admin-review`,
        { decision, adminNotes: `Manually ${decision} by Super User.` },
        { headers }
      );
      showAlert('Claim Reviewed', res.data.message || `Claim ${decision}.`);
      loadDashboard();
    } catch (err) {
      showAlert('Error', err.response?.data?.error || 'Failed to review claim.');
    }
  };

  const openAddCategory = () => {
    setEditingCategory(null);
    setCatName('');
    setCatIcon('tag-outline');
    setCatModal(true);
  };

  const openEditCategory = (cat) => {
    setEditingCategory(cat);
    setCatName(cat.name || '');
    setCatIcon(cat.icon || 'tag-outline');
    setCatModal(true);
  };

  const handleSaveCategory = async () => {
    if (!catName.trim()) {
      showAlert('Missing Name', 'Please enter a category name.');
      return;
    }
    setSavingCat(true);
    try {
      const headers = await getHeaders();
      if (editingCategory) {
        const res = await axios.put(
          `${API_BASE}/categories/${editingCategory._id}`,
          { name: catName.trim(), icon: catIcon },
          { headers }
        );
        showAlert('Updated', res.data.message);
      } else {
        const res = await axios.post(
          `${API_BASE}/categories`,
          { name: catName.trim(), icon: catIcon },
          { headers }
        );
        showAlert('Created', res.data.message);
      }
      setCatModal(false);
      loadDashboard();
    } catch (err) {
      showAlert('Error', err.response?.data?.error || 'Failed to save category.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleToggleCategory = async (cat) => {
    try {
      const headers = await getHeaders();
      await axios.put(`${API_BASE}/categories/${cat._id}`, { isActive: cat.isActive === false }, { headers });
      loadDashboard();
    } catch (err) {
      showAlert('Error', 'Failed to update category status.');
    }
  };

  const handleDeleteCategory = (cat) => {
    showConfirm({
      title: 'Delete Category?',
      message: `Are you sure you want to delete "${cat.name}"? Existing items will keep their label, but it will no longer appear in category selectors.`,
      tone: 'warning',
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          const headers = await getHeaders();
          await axios.delete(`${API_BASE}/categories/${cat._id}`, { headers });
          showAlert('Deleted', `Category "${cat.name}" deleted.`, 'success');
          loadDashboard();
        } catch (err) {
          showAlert('Error', err.response?.data?.error || 'Failed to delete category.', 'danger');
        }
      },
    });
  };

  const handleSaveAiSettings = async (clearKey = false) => {
    setSavingAi(true);
    try {
      const headers = await getHeaders();
      const res = await axios.put(
        `${API_BASE}/admin/ai-settings`,
        {
          enableGeminiAi: aiEnabled,
          geminiModel: aiModel,
          geminiApiKey: clearKey ? '' : aiKeyInput.trim(),
          clearApiKey: clearKey,
        },
        { headers }
      );
      const s = res.data.settings || {};
      setAiEnabled(Boolean(s.enableGeminiAi));
      setAiHasKey(Boolean(s.hasApiKey));
      setAiMaskedKey(s.maskedApiKey || '');
      setAiModel(s.geminiModel || 'gemini-helium');
      setAiKeyInput('');
      showAlert('AI Settings Updated', res.data.message);
    } catch (err) {
      showAlert('Error', err.response?.data?.error || 'Failed to save AI settings.');
    } finally {
      setSavingAi(false);
    }
  };

  const handleAddUniversity = async () => {
    if (!uniName.trim() || !uniDomain.trim()) {
      showAlert('Missing Fields', 'Enter university name and domain.');
      return;
    }
    try {
      const headers = await getHeaders();
      await axios.post(
        `${API_BASE}/admin/universities`,
        { name: uniName.trim(), domain: uniDomain.trim(), city: uniCity.trim() || 'Islamabad' },
        { headers }
      );
      setUniModal(false);
      setUniName('');
      setUniDomain('');
      showAlert('Added', 'University added successfully.');
      loadDashboard();
    } catch (err) {
      showAlert('Error', err.response?.data?.error || 'Failed to add university.');
    }
  };

  const handleToggleUniversity = async (id) => {
    try {
      const headers = await getHeaders();
      await axios.put(`${API_BASE}/admin/universities/${id}/toggle`, {}, { headers });
      loadDashboard();
    } catch (err) {
      showAlert('Error', 'Failed to toggle university.');
    }
  };

  const handleExportCsv = async () => {
    try {
      const headers = await getHeaders();
      const res = await axios.get(`${API_BASE}/admin/export-csv`, { headers });
      const csvText = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
      if (Platform.OS === 'web') {
        const blob = new Blob([csvText], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'smuirs-report.csv';
        a.click();
      } else {
        showAlert('CSV Export Ready', `${csvText.split('\n').length - 1} rows generated.`);
      }
    } catch (err) {
      showAlert('Error', 'Failed to export CSV.');
    }
  };

  const stats = data?.stats || {};

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction onPress={() => navigation.goBack()} color={palette.text} />
        <Appbar.Content
          title="Super Admin Module"
          subtitle="Global Multi-University Control"
          titleStyle={{ color: palette.text, fontWeight: '800', fontSize: 18 }}
          subtitleStyle={{ color: palette.primary, fontSize: 11, fontWeight: '600' }}
        />
        <Appbar.Action icon="download-outline" color={palette.primary} onPress={handleExportCsv} />
        <Appbar.Action icon="refresh" color={palette.primary} onPress={loadDashboard} />
      </Appbar.Header>

      {/* Navigation Tabs */}
      <View style={styles.tabsWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: spacing.md }}>
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <Chip
                key={t.id}
                compact
                icon={t.icon}
                selected={active}
                selectedColor={palette.primary}
                onPress={() => setActiveTab(t.id)}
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
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={palette.primary} />
        </View>
      ) : error ? (
        <View style={styles.centered}>
          <Text variant="titleMedium" style={{ color: palette.danger, fontWeight: '700' }}>Access Error</Text>
          <Text variant="bodySmall" style={{ color: palette.textMuted, marginTop: 4, textAlign: 'center' }}>{error}</Text>
          <Button mode="contained" onPress={loadDashboard} style={{ marginTop: spacing.md }}>Retry</Button>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.container}>
            {/* OVERVIEW TAB */}
            {activeTab === 'overview' && (
              <>
                <View style={styles.kpiGrid}>
                  {[
                    { label: 'Total Users', value: stats.totalUsers ?? 0, color: palette.primary },
                    { label: 'Active Items', value: stats.totalItems ?? 0, color: palette.secondary },
                    { label: 'Recovery Rate', value: `${stats.recoveryRate ?? 0}%`, color: palette.success },
                    { label: 'AI Matches', value: stats.totalMatches ?? 0, color: palette.primary },
                    { label: 'Pending Claims', value: stats.pendingClaims ?? 0, color: palette.warning },
                    { label: 'Suspended', value: stats.suspendedUsers ?? 0, color: palette.danger },
                  ].map((k) => (
                    <Surface key={k.label} style={styles.kpiCard} elevation={1}>
                      <Text variant="headlineSmall" style={{ color: k.color, fontWeight: '800' }}>{k.value}</Text>
                      <Text variant="labelSmall" style={{ color: palette.textMuted, marginTop: 2 }}>{k.label}</Text>
                    </Surface>
                  ))}
                </View>

                <Surface style={styles.card} elevation={1}>
                  <Text variant="titleSmall" style={styles.cardTitle}>System Notices</Text>
                  {(data?.systemNotices || []).map((n) => (
                    <View key={n.id} style={styles.noticeRow}>
                      <Text variant="bodySmall" style={{ color: palette.text }}>{n.text}</Text>
                    </View>
                  ))}
                </Surface>

                <Surface style={styles.card} elevation={1}>
                  <Text variant="titleSmall" style={styles.cardTitle}>Category Breakdown</Text>
                  {(data?.categoryBreakdown || []).map((c) => (
                    <List.Item
                      key={c._id || 'Other'}
                      title={c._id || 'Other'}
                      right={() => <Chip compact>{c.count}</Chip>}
                    />
                  ))}
                </Surface>
              </>
            )}

            {/* USERS TAB */}
            {activeTab === 'users' && (
              <>
                <Searchbar
                  placeholder="Search users by name or email..."
                  value={userSearch}
                  onChangeText={setUserSearch}
                  onSubmitEditing={searchUsers}
                  onIconPress={searchUsers}
                  style={styles.searchbar}
                />
                {users.map((u) => (
                  <Surface key={u._id} style={styles.card} elevation={1}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text variant="titleSmall" style={{ color: palette.text, fontWeight: '700' }}>{u.name}</Text>
                        <Text variant="bodySmall" style={{ color: palette.textMuted }}>{u.email}</Text>
                      </View>
                      <Chip
                        compact
                        style={{ backgroundColor: u.role === 'superadmin' ? palette.dangerSoft : palette.primarySoft }}
                        textStyle={{ color: u.role === 'superadmin' ? palette.danger : palette.primary, fontWeight: '700', fontSize: 11 }}
                      >
                        {(u.role || 'student').toUpperCase()}
                      </Chip>
                    </View>
                    <View style={styles.actionRow}>
                      <Button mode="outlined" compact icon="account-cog-outline" onPress={() => openRoleModal(u)}>
                        Assign Role
                      </Button>
                      <Button
                        mode="outlined"
                        compact
                        onPress={() => { setResetTarget(u); setNewPassword('password123'); setResetModal(true); }}
                      >
                        Reset PW
                      </Button>
                      {u.role !== 'superadmin' && (
                        <Button
                          mode="contained-tonal"
                          compact
                          textColor={u.isActive === false ? palette.success : palette.danger}
                          onPress={() => handleToggleUserStatus(u)}
                        >
                          {u.isActive === false ? 'Activate' : 'Suspend'}
                        </Button>
                      )}
                    </View>
                  </Surface>
                ))}
              </>
            )}

            {/* ITEMS & CLAIMS TAB */}
            {activeTab === 'items' && (
              <>
                <Surface style={styles.card} elevation={1}>
                  <Text variant="titleSmall" style={styles.cardTitle}>Pending Claims Queue ({(data?.claimsQueue || []).length})</Text>
                  {(data?.claimsQueue || []).length === 0 ? (
                    <Text variant="bodySmall" style={{ color: palette.textMuted }}>No pending claims awaiting review.</Text>
                  ) : (
                    (data?.claimsQueue || []).map((c) => (
                      <View key={c._id} style={styles.subItem}>
                        <Text variant="labelLarge" style={{ color: palette.text, fontWeight: '700' }}>
                          {c.itemId?.title || 'Item'} — {Math.round((c.verificationScore || 0) * 100)}%
                        </Text>
                        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                          Claimant: {c.claimantId?.name} ({c.claimantId?.email})
                        </Text>
                        <View style={styles.actionRow}>
                          <Button mode="contained" compact buttonColor={palette.success} onPress={() => handleReviewClaim(c._id, 'approved')}>
                            Approve
                          </Button>
                          <Button mode="outlined" compact textColor={palette.danger} onPress={() => handleReviewClaim(c._id, 'rejected')}>
                            Reject
                          </Button>
                        </View>
                      </View>
                    ))
                  )}
                </Surface>

                <Surface style={styles.card} elevation={1}>
                  <Text variant="titleSmall" style={styles.cardTitle}>Recent Item Reports ({(data?.recentItems || []).length})</Text>
                  {(data?.recentItems || []).map((it) => (
                    <View key={it._id} style={styles.subItem}>
                      <View style={styles.rowBetween}>
                        <View style={{ flex: 1 }}>
                          <Text variant="labelLarge" style={{ color: palette.text, fontWeight: '700' }}>{it.title}</Text>
                          <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                            {(it.type || '').toUpperCase()} • {it.category} • {it.location}
                          </Text>
                        </View>
                        <IconButton icon="delete-outline" iconColor={palette.danger} size={20} onPress={() => handleDeleteItem(it._id)} />
                      </View>
                    </View>
                  ))}
                </Surface>
              </>
            )}

            {/* CATEGORIES CRUD TAB */}
            {activeTab === 'categories' && (
              <>
                <Button mode="contained" icon="plus" onPress={openAddCategory} style={{ marginBottom: spacing.md, borderRadius: 12 }}>
                  Add New Category
                </Button>
                {categories.map((cat) => (
                  <Surface key={cat._id} style={styles.card} elevation={1}>
                    <View style={styles.rowBetween}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                        <IconButton icon={cat.icon || 'tag-outline'} iconColor={palette.primary} size={22} style={{ margin: 0, marginRight: 6 }} />
                        <View style={{ flex: 1 }}>
                          <Text variant="titleSmall" style={{ color: palette.text, fontWeight: '700' }}>{cat.name}</Text>
                          <Text variant="labelSmall" style={{ color: cat.isActive === false ? palette.danger : palette.success, fontWeight: '600' }}>
                            {cat.isActive === false ? 'Disabled (Hidden in app)' : 'Active (Visible in app)'}
                          </Text>
                        </View>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <IconButton icon="pencil-outline" iconColor={palette.primary} size={20} onPress={() => openEditCategory(cat)} />
                        <IconButton
                          icon={cat.isActive === false ? 'eye-off-outline' : 'eye-outline'}
                          iconColor={cat.isActive === false ? palette.textMuted : palette.success}
                          size={20}
                          onPress={() => handleToggleCategory(cat)}
                        />
                        <IconButton icon="delete-outline" iconColor={palette.danger} size={20} onPress={() => handleDeleteCategory(cat)} />
                      </View>
                    </View>
                  </Surface>
                ))}
              </>
            )}

            {/* UNIVERSITIES TAB */}
            {activeTab === 'universities' && (
              <>
                <Button mode="contained" icon="plus" onPress={() => setUniModal(true)} style={{ marginBottom: spacing.md, borderRadius: 12 }}>
                  Add New University
                </Button>
                {(data?.universities || []).map((uni) => (
                  <Surface key={uni._id} style={styles.card} elevation={1}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text variant="titleSmall" style={{ color: palette.text, fontWeight: '700' }}>{uni.name}</Text>
                        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                          @{uni.domain} • {uni.city || 'Pakistan'}
                        </Text>
                      </View>
                      <Button mode="outlined" compact onPress={() => handleToggleUniversity(uni._id)}>
                        {uni.isActive === false ? 'Enable' : 'Active'}
                      </Button>
                    </View>
                  </Surface>
                ))}
              </>
            )}

            {/* AI SETTINGS TAB */}
            {activeTab === 'ai' && (
              <>
              <Surface style={styles.card} elevation={1}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text variant="titleMedium" style={{ color: palette.text, fontWeight: '800' }}>
                      Gemini AI Studio Engine
                    </Text>
                    <Text variant="bodySmall" style={{ color: palette.textMuted, marginTop: 2 }}>
                      Toggle cloud Gemini AI for ownership Q&A grading, item matching, and visual search. When disabled, the built-in local AI engine runs automatically.
                    </Text>
                  </View>
                  <Switch value={aiEnabled} onValueChange={setAiEnabled} color={palette.primary} />
                </View>

                <View style={styles.aiStatusBox}>
                  <View style={styles.rowBetween}>
                    <Text variant="labelMedium" style={{ color: palette.textMuted, fontWeight: '600' }}>
                      Active Engine
                    </Text>
                    <View
                      style={[
                        styles.statusPill,
                        { backgroundColor: aiEnabled ? palette.successSoft : palette.surface },
                      ]}
                    >
                      <Text
                        style={{
                          color: aiEnabled ? palette.success : palette.textMuted,
                          fontWeight: '700',
                          fontSize: 11,
                        }}
                      >
                        {aiEnabled ? 'Gemini AI Enabled' : 'Local AI Fallback'}
                      </Text>
                    </View>
                  </View>

                  <Divider style={{ marginVertical: 8, backgroundColor: '#D8E0EB' }} />

                  <View style={styles.rowBetween}>
                    <Text variant="labelMedium" style={{ color: palette.textMuted, fontWeight: '600' }}>
                      Saved API Key
                    </Text>
                    <Text
                      variant="labelMedium"
                      numberOfLines={1}
                      ellipsizeMode="middle"
                      style={{
                        color: aiHasKey ? palette.primary : palette.warning,
                        fontWeight: '700',
                        maxWidth: '62%',
                      }}
                    >
                      {aiHasKey ? aiMaskedKey : 'Not Configured'}
                    </Text>
                  </View>
                </View>

                <TextInput
                  mode="outlined"
                  label="Google AI Studio API Key"
                  placeholder={aiHasKey ? 'Leave blank to keep existing key, or paste new key' : 'Paste your Gemini API key here'}
                  value={aiKeyInput}
                  onChangeText={setAiKeyInput}
                  secureTextEntry={!showAiKey}
                  autoCapitalize="none"
                  left={<TextInput.Icon icon="key-outline" />}
                  right={
                    <TextInput.Icon
                      icon={showAiKey ? 'eye-off-outline' : 'eye-outline'}
                      onPress={() => setShowAiKey(!showAiKey)}
                    />
                  }
                  style={styles.input}
                />

                <Text variant="labelMedium" style={{ color: palette.textMuted, marginBottom: 6, marginTop: 4 }}>
                  Gemini Model
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: spacing.md }}>
                  {GEMINI_MODELS.map((m) => {
                    const active = aiModel === m.id;
                    return (
                      <Chip
                        key={m.id}
                        compact
                        selected={active}
                        selectedColor={palette.primary}
                        onPress={() => setAiModel(m.id)}
                        style={{
                          backgroundColor: active ? palette.primarySoft : palette.surfaceAlt,
                          borderWidth: 1,
                          borderColor: active ? palette.primary : '#D8E0EB',
                        }}
                        textStyle={{ color: active ? palette.onPrimarySoft : palette.textMuted, fontWeight: active ? '700' : '500' }}
                      >
                        {m.label}
                      </Chip>
                    );
                  })}
                </View>

                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  {aiHasKey && (
                    <Button
                      mode="outlined"
                      textColor={palette.danger}
                      onPress={() =>
                        showConfirm({
                          title: 'Clear Saved API Key?',
                          message: 'This removes the stored Gemini API key and switches AI operations back to the built-in local AI engine.',
                          tone: 'warning',
                          confirmLabel: 'Clear Key',
                          onConfirm: () => handleSaveAiSettings(true),
                        })
                      }
                      disabled={savingAi}
                      style={{ flex: 1, borderRadius: 12 }}
                    >
                      Clear Key
                    </Button>
                  )}
                  <Button
                    mode="contained"
                    icon="content-save-outline"
                    onPress={() => handleSaveAiSettings(false)}
                    loading={savingAi}
                    disabled={savingAi}
                    style={{ flex: 2, borderRadius: 12 }}
                  >
                    Save AI Settings
                  </Button>
                </View>
              </Surface>

              <Surface style={styles.card} elevation={1}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.xs }}>
                  <IconButton icon="cpu-64-bit" iconColor={palette.primary} size={22} style={{ margin: 0, marginRight: 6 }} />
                  <Text variant="titleSmall" style={{ color: palette.text, fontWeight: '800' }}>
                    How the Built-In Local AI Engine Works
                  </Text>
                </View>
                <Text variant="bodySmall" style={{ color: palette.textMuted, marginBottom: spacing.sm, lineHeight: 19 }}>
                  Runs 100% free on the backend with zero API quota or internet dependency whenever Gemini AI is disabled or rate-limited:
                </Text>

                <View style={styles.noticeRow}>
                  <Text variant="labelLarge" style={{ color: palette.text, fontWeight: '700' }}>
                    1. Visual Feature Matching & Photo Search
                  </Text>
                  <Text variant="bodySmall" style={{ color: palette.textMuted, marginTop: 2, lineHeight: 18 }}>
                    Extracts a 64-dimensional normalized vector (color/byte distribution + texture gradients) from uploaded item photos and computes Cosine Similarity to find visually similar items.
                  </Text>
                </View>

                <View style={styles.noticeRow}>
                  <Text variant="labelLarge" style={{ color: palette.text, fontWeight: '700' }}>
                    2. Explainable Hybrid Lost ↔ Found Matching
                  </Text>
                  <Text variant="bodySmall" style={{ color: palette.textMuted, marginTop: 2, lineHeight: 18 }}>
                    Combines visual similarity with keyword & prefix overlap, category match, and campus/location proximity to produce transparent match percentages in AI Hub.
                  </Text>
                </View>

                <View style={styles.noticeRow}>
                  <Text variant="labelLarge" style={{ color: palette.text, fontWeight: '700' }}>
                    3. Semantic Q&A Verification & Candidate Ranking
                  </Text>
                  <Text variant="bodySmall" style={{ color: palette.textMuted, marginTop: 2, lineHeight: 18 }}>
                    Grades multiple claimants' answers using synonym groups (e.g. navy ↔ blue, laptop ↔ macbook), Levenshtein typo tolerance, and character bigram matching — auto-approving high scores (≥65%) with a 4-digit Handover PIN and ranking all candidates for the reporter.
                  </Text>
                </View>
              </Surface>
              </>
            )}

            {/* AUDIT LOGS TAB */}
            {activeTab === 'audit' && (
              <Surface style={styles.card} elevation={1}>
                <Text variant="titleSmall" style={styles.cardTitle}>Admin Audit Trail</Text>
                {(data?.auditLogs || []).length === 0 ? (
                  <Text variant="bodySmall" style={{ color: palette.textMuted }}>No audit entries recorded yet.</Text>
                ) : (
                  (data?.auditLogs || []).map((log, idx) => (
                    <React.Fragment key={log._id || idx}>
                      <List.Item
                        title={log.action}
                        description={`${log.details || ''} • by ${log.adminEmail || 'admin'} • ${new Date(log.createdAt).toLocaleString()}`}
                        left={(p) => <List.Icon {...p} icon="shield-check-outline" color={palette.primary} />}
                      />
                      {idx < (data?.auditLogs || []).length - 1 && <Divider />}
                    </React.Fragment>
                  ))
                )}
              </Surface>
            )}
          </View>
        </ScrollView>
      )}

      {/* Add University Modal */}
      <Portal>
        <Modal visible={catModal} onDismiss={() => setCatModal(false)} contentContainerStyle={styles.modalBox}>
          <Text variant="titleMedium" style={{ fontWeight: '800', color: palette.text, marginBottom: spacing.sm }}>
            {editingCategory ? 'Edit Category' : 'Add New Category'}
          </Text>
          <TextInput
            mode="outlined"
            label="Category Name"
            placeholder="e.g. Books & Notes"
            value={catName}
            onChangeText={setCatName}
            style={styles.input}
          />
          <Text variant="labelMedium" style={{ color: palette.textMuted, marginBottom: 6 }}>
            Choose Icon
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: spacing.md }}>
            {ICON_PRESETS.map((ic) => {
              const active = catIcon === ic;
              return (
                <Chip
                  key={ic}
                  compact
                  icon={ic}
                  selected={active}
                  onPress={() => setCatIcon(ic)}
                  style={{
                    backgroundColor: active ? palette.primarySoft : palette.surfaceAlt,
                    borderWidth: 1,
                    borderColor: active ? palette.primary : '#D8E0EB',
                  }}
                >
                  {ic.split('-')[0]}
                </Chip>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button mode="outlined" onPress={() => setCatModal(false)} style={{ flex: 1, borderRadius: 12 }}>
              Cancel
            </Button>
            <Button
              mode="contained"
              onPress={handleSaveCategory}
              loading={savingCat}
              disabled={savingCat}
              style={{ flex: 1, borderRadius: 12 }}
            >
              {editingCategory ? 'Update' : 'Create'}
            </Button>
          </View>
        </Modal>

        <Modal visible={uniModal} onDismiss={() => setUniModal(false)} contentContainerStyle={styles.modalBox}>
          <Text variant="titleMedium" style={{ fontWeight: '800', color: palette.text, marginBottom: spacing.sm }}>
            Add University
          </Text>
          <TextInput mode="outlined" label="University Name" value={uniName} onChangeText={setUniName} style={styles.input} />
          <TextInput mode="outlined" label="Email Domain (e.g. fast.edu.pk)" value={uniDomain} onChangeText={setUniDomain} autoCapitalize="none" style={styles.input} />
          <TextInput mode="outlined" label="City" value={uniCity} onChangeText={setUniCity} style={styles.input} />
          <Button mode="contained" onPress={handleAddUniversity} style={{ marginTop: spacing.xs, borderRadius: 12 }}>
            Save University
          </Button>
        </Modal>

        <Modal visible={resetModal} onDismiss={() => setResetModal(false)} contentContainerStyle={styles.modalBox}>
          <Text variant="titleMedium" style={{ fontWeight: '800', color: palette.text, marginBottom: spacing.xs }}>
            Reset Password
          </Text>
          <Text variant="bodySmall" style={{ color: palette.textMuted, marginBottom: spacing.sm }}>
            Set a new password for {resetTarget?.email}
          </Text>
          <TextInput mode="outlined" label="New Password" value={newPassword} onChangeText={setNewPassword} style={styles.input} />
          <Button mode="contained" onPress={handleResetPassword} style={{ marginTop: spacing.xs, borderRadius: 12 }}>
            Update Password
          </Button>
        </Modal>

        <Modal visible={roleModal} onDismiss={() => setRoleModal(false)} contentContainerStyle={styles.modalBox}>
          <Text variant="titleMedium" style={{ fontWeight: '800', color: palette.text, marginBottom: 2 }}>
            Assign Role
          </Text>
          <Text variant="bodySmall" style={{ color: palette.textMuted, marginBottom: spacing.sm }}>
            {roleTarget?.name} ({roleTarget?.email})
          </Text>
          <RadioButton.Group onValueChange={setSelectedRole} value={selectedRole}>
            {ROLE_OPTIONS.map((r) => {
              const active = selectedRole === r.id;
              return (
                <Surface
                  key={r.id}
                  style={[
                    styles.roleOption,
                    active && { borderColor: palette.primary, backgroundColor: palette.primarySoft },
                  ]}
                  elevation={0}
                >
                  <List.Item
                    title={r.label}
                    description={r.desc}
                    titleStyle={{ color: palette.text, fontWeight: '700', fontSize: 14 }}
                    descriptionStyle={{ color: palette.textMuted, fontSize: 12 }}
                    onPress={() => setSelectedRole(r.id)}
                    right={() => <RadioButton value={r.id} color={palette.primary} />}
                    style={{ paddingVertical: 2 }}
                  />
                </Surface>
              );
            })}
          </RadioButton.Group>
          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
            <Button mode="outlined" onPress={() => setRoleModal(false)} style={{ flex: 1, borderRadius: 12 }}>
              Cancel
            </Button>
            <Button
              mode="contained"
              onPress={handleAssignRole}
              loading={savingRole}
              disabled={savingRole}
              style={{ flex: 1, borderRadius: 12 }}
            >
              Save Role
            </Button>
          </View>
        </Modal>
      </Portal>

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
  tabsWrap: { paddingVertical: spacing.sm, maxWidth: 720, width: '100%', alignSelf: 'center' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  scroll: { padding: spacing.md, paddingBottom: spacing.xl },
  container: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  kpiCard: {
    width: '48%',
    backgroundColor: palette.surface,
    borderRadius: 18,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#D8E0EB',
    ...softShadow,
  },
  card: {
    backgroundColor: palette.surface,
    borderRadius: 20,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: '#D8E0EB',
    ...softShadow,
  },
  cardTitle: { color: palette.text, fontWeight: '800', marginBottom: spacing.sm },
  noticeRow: {
    backgroundColor: palette.surfaceAlt,
    borderRadius: 12,
    padding: 10,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#D8E0EB',
  },
  searchbar: {
    backgroundColor: palette.surface,
    borderRadius: 24,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: '#D8E0EB',
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: spacing.sm },
  subItem: {
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  input: { marginBottom: spacing.sm, backgroundColor: palette.surfaceAlt },
  aiStatusBox: {
    backgroundColor: palette.surfaceAlt,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#D8E0EB',
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D8E0EB',
  },
  roleOption: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D8E0EB',
    backgroundColor: palette.surfaceAlt,
    marginBottom: 8,
    overflow: 'hidden',
  },
  modalBox: {
    backgroundColor: palette.surface,
    margin: spacing.lg,
    padding: spacing.lg,
    borderRadius: 22,
    maxWidth: 400,
    width: '92%',
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: '#D8E0EB',
  },
});
