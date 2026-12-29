import React, { useState, useEffect } from 'react';
import { View, StyleSheet, Alert, ScrollView, Platform } from 'react-native';
import {
  Appbar, Surface, Text, TextInput, Button, SegmentedButtons,
  Portal, Modal, List, Divider, Chip, IconButton, HelperText,
} from 'react-native-paper';
import axios from 'axios';
import { API_BASE } from '../config';
import { palette, spacing } from '../theme';

export default function RegisterScreen({ navigation }) {
  const [accountType, setAccountType] = useState('university'); // 'university' | 'public'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('student');
  const [showPassword, setShowPassword] = useState(false);
  const [universities, setUniversities] = useState([]);
  const [selectedUniversity, setSelectedUniversity] = useState(null);
  const [loading, setLoading] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const showAlert = (heading, msg, onOk) => {
    if (Platform.OS === 'web') {
      window.alert(`${heading}\n\n${msg}`);
      if (onOk) onOk();
    } else {
      Alert.alert(heading, msg, onOk ? [{ text: 'Go to Login', onPress: onOk }] : undefined);
    }
  };

  useEffect(() => { fetchUniversities(); }, []);

  const fetchUniversities = async () => {
    try {
      const res = await axios.get(`${API_BASE}/university`);
      setUniversities(res.data || []);
      if (res.data?.length > 0) setSelectedUniversity(res.data[0]);
    } catch (err) {
      setErrorMsg('Unable to load universities. Ensure the backend server is running.');
    }
  };

  const handleRegister = async () => {
    setErrorMsg('');
    if (!name.trim() || !email.trim() || !password) {
      setErrorMsg('Please fill in your name, email, and password.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }
    if (accountType === 'university' && !selectedUniversity) {
      setErrorMsg('Please select your university.');
      return;
    }

    setLoading(true);
    try {
      if (accountType === 'university') {
        const verifyRes = await axios.post(`${API_BASE}/university/verify`, { email: email.trim() });
        if (verifyRes.data.universityId !== selectedUniversity._id) {
          setErrorMsg(`Email domain must match @${selectedUniversity.domain} for ${selectedUniversity.name}.`);
          setLoading(false);
          return;
        }
      }

      await axios.post(`${API_BASE}/auth/register`, {
        name: name.trim(),
        email: email.trim(),
        password,
        accountType,
        universityId: accountType === 'university' ? selectedUniversity._id : null,
        role: accountType === 'university' ? role : 'student',
      });

      showAlert(
        'Account Created',
        accountType === 'university'
          ? `Your ${selectedUniversity.name} account is ready! You will see your university's lost & found items by default.`
          : 'Your Public account is ready! You can browse and report items across public and campus listings.',
        () => navigation.navigate('Login')
      );
    } catch (err) {
      setErrorMsg(err.response?.data?.error || err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction onPress={() => navigation.navigate('Login')} color={palette.text} />
        <Appbar.Content title="Create Account" titleStyle={{ color: palette.text, fontWeight: '700' }} />
      </Appbar.Header>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.container}>
          <Surface style={styles.card} elevation={2}>
            <Text variant="titleLarge" style={styles.cardTitle}>Choose Account Type</Text>
            <Text variant="bodySmall" style={styles.cardSub}>
              {accountType === 'university'
                ? 'University accounts show your campus lost & found items by default and pre-select your university when reporting.'
                : 'Public accounts let anyone sign up with a personal email and browse or report items across any campus or public area.'}
            </Text>

            <SegmentedButtons
              value={accountType}
              onValueChange={(val) => { setAccountType(val); setErrorMsg(''); }}
              buttons={[
                { value: 'university', label: 'University', icon: 'school-outline' },
                { value: 'public', label: 'Public', icon: 'earth' },
              ]}
              style={{ marginBottom: spacing.md }}
            />

            <TextInput
              mode="outlined"
              label="Full Name"
              value={name}
              onChangeText={setName}
              left={<TextInput.Icon icon="account-outline" />}
              style={styles.input}
              outlineColor={palette.border}
            />

            <TextInput
              mode="outlined"
              label={accountType === 'university' ? 'University Email' : 'Email Address'}
              placeholder={
                accountType === 'university' && selectedUniversity
                  ? `you@${selectedUniversity.domain}`
                  : 'you@gmail.com'
              }
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              left={<TextInput.Icon icon="email-outline" />}
              style={styles.input}
              outlineColor={palette.border}
            />

            <TextInput
              mode="outlined"
              label="Password (min 6 chars)"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              left={<TextInput.Icon icon="lock-outline" />}
              right={
                <TextInput.Icon
                  icon={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  onPress={() => setShowPassword(!showPassword)}
                />
              }
              style={styles.input}
              outlineColor={palette.border}
            />

            {accountType === 'university' ? (
              <>
                <Text variant="labelMedium" style={styles.fieldLabel}>Campus Role</Text>
                <SegmentedButtons
                  value={role}
                  onValueChange={setRole}
                  buttons={[
                    { value: 'student', label: 'Student', icon: 'school-outline' },
                    { value: 'staff', label: 'Faculty / Staff', icon: 'briefcase-outline' },
                  ]}
                  style={{ marginBottom: spacing.md }}
                />

                <Text variant="labelMedium" style={styles.fieldLabel}>Select Your University</Text>
                <Button
                  mode="outlined"
                  icon="domain"
                  contentStyle={{ justifyContent: 'flex-start', height: 48 }}
                  onPress={() => setPickerVisible(true)}
                  style={styles.pickerBtn}
                >
                  {selectedUniversity ? selectedUniversity.name : 'Select University...'}
                </Button>

                {selectedUniversity && (
                  <Chip icon="check-decagram" compact style={styles.domainChip} textStyle={{ color: palette.secondary, fontSize: 12 }}>
                    Requires @{selectedUniversity.domain} email
                  </Chip>
                )}
              </>
            ) : (
              <Chip icon="earth" compact style={styles.domainChip} textStyle={{ color: palette.secondary, fontSize: 12 }}>
                Any valid email accepted • Select a university optionally when posting items
              </Chip>
            )}

            {errorMsg ? (
              <HelperText type="error" visible={true} style={{ marginTop: spacing.xs }}>
                {errorMsg}
              </HelperText>
            ) : null}

            <Button
              mode="contained"
              icon="account-check-outline"
              onPress={handleRegister}
              loading={loading}
              disabled={loading}
              buttonColor={palette.secondary}
              textColor="#FFFFFF"
              contentStyle={{ height: 48 }}
              style={{ marginTop: spacing.md, borderRadius: 12 }}
            >
              Create {accountType === 'university' ? 'University' : 'Public'} Account
            </Button>

            <View style={styles.footerRow}>
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>Already registered? </Text>
              <Button mode="text" compact onPress={() => navigation.navigate('Login')}>Sign In</Button>
            </View>
          </Surface>
        </View>
      </ScrollView>

      <Portal>
        <Modal visible={pickerVisible} onDismiss={() => setPickerVisible(false)} contentContainerStyle={styles.modalBox}>
          <View style={styles.modalHeader}>
            <Text variant="titleMedium" style={{ color: palette.text, fontWeight: '700' }}>Select University</Text>
            <IconButton icon="close" size={20} onPress={() => setPickerVisible(false)} />
          </View>
          <Divider style={{ marginBottom: spacing.sm }} />
          {universities.map((u) => (
            <List.Item
              key={u._id}
              title={u.name}
              description={`@${u.domain} • ${u.city}`}
              left={(props) => <List.Icon {...props} icon="school" color={palette.primary} />}
              right={(props) =>
                selectedUniversity?._id === u._id ? <List.Icon {...props} icon="check-circle" color={palette.secondary} /> : null
              }
              onPress={() => {
                setSelectedUniversity(u);
                setPickerVisible(false);
              }}
              style={styles.uniItem}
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
  scroll: { padding: spacing.lg, paddingBottom: spacing.xl },
  container: { width: '100%', maxWidth: 460, alignSelf: 'center' },
  card: {
    backgroundColor: palette.surface, borderRadius: 20, padding: spacing.lg,
    borderWidth: 1, borderColor: palette.border,
  },
  cardTitle: { color: palette.text, fontWeight: '700' },
  cardSub: { color: palette.textMuted, marginBottom: spacing.md, marginTop: 2, lineHeight: 18 },
  input: { marginBottom: spacing.sm, backgroundColor: palette.surfaceAlt },
  fieldLabel: { color: palette.textMuted, marginBottom: spacing.xs, marginTop: spacing.xs },
  pickerBtn: { borderColor: palette.border, borderRadius: 12, marginBottom: spacing.sm },
  domainChip: { alignSelf: 'flex-start', backgroundColor: palette.secondarySoft, marginBottom: spacing.xs },
  footerRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: spacing.md },
  modalBox: {
    backgroundColor: palette.surface, margin: spacing.lg, padding: spacing.lg,
    borderRadius: 20, maxWidth: 440, width: '92%', alignSelf: 'center',
    borderWidth: 1, borderColor: palette.border,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  uniItem: { borderRadius: 12, marginBottom: 4 },
});
