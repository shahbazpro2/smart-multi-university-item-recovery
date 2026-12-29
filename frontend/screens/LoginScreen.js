import React, { useState, useEffect } from 'react';
import {
  View, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, TouchableOpacity,
} from 'react-native';
import {
  Surface, Text, TextInput, Button, HelperText, Avatar, Checkbox,
} from 'react-native-paper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { AUTH_URL } from '../config';
import { palette, spacing, softShadow } from '../theme';

const SAVED_CREDENTIALS_KEY = 'savedCredentials';

export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const loadSavedCredentials = async () => {
      try {
        const raw = await AsyncStorage.getItem(SAVED_CREDENTIALS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.email) setEmail(parsed.email);
          if (parsed?.password) setPassword(parsed.password);
          setRememberMe(true);
        }
      } catch (e) {
        console.log('Load saved credentials error:', e);
      }
    };
    loadSavedCredentials();
  }, []);

  const handleToggleRemember = async () => {
    const next = !rememberMe;
    setRememberMe(next);
    if (!next) {
      try {
        await AsyncStorage.removeItem(SAVED_CREDENTIALS_KEY);
      } catch (e) {}
    }
  };

  const handleLogin = async () => {
    setErrorMsg('');
    if (!email.trim() || !password) {
      setErrorMsg('Please enter your email and password.');
      return;
    }
    setLoading(true);
    try {
      const cleanEmail = email.trim();
      const res = await axios.post(`${AUTH_URL}/login`, { email: cleanEmail, password });
      const { token, user } = res.data;
      await AsyncStorage.setItem('userToken', token);
      await AsyncStorage.setItem('userData', JSON.stringify(user));

      if (rememberMe) {
        await AsyncStorage.setItem(
          SAVED_CREDENTIALS_KEY,
          JSON.stringify({ email: cleanEmail, password })
        );
      } else {
        await AsyncStorage.removeItem(SAVED_CREDENTIALS_KEY);
      }

      navigation.replace('Home');
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Network error. Make sure the backend server is running.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.container}>
            {/* Brand Header */}
            <View style={styles.brand}>
              <Avatar.Icon size={72} icon="magnify-scan" style={styles.brandIcon} color="#fff" />
              <Text variant="headlineMedium" style={styles.title}>Smart Multi-University</Text>
              <Text variant="bodyMedium" style={styles.subtitle}>AI-Powered Item Recovery System</Text>
            </View>

            {/* Auth Card */}
            <Surface style={styles.card} elevation={2}>
              <Text variant="titleLarge" style={styles.cardTitle}>Welcome Back</Text>
              <Text variant="bodySmall" style={styles.cardSubtitle}>
                Sign in with your university or public account
              </Text>

              <TextInput
                mode="outlined"
                label="Email Address"
                placeholder="student1@szabist.edu.pk"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                textContentType="emailAddress"
                left={<TextInput.Icon icon="email-outline" />}
                style={styles.input}
                outlineColor={palette.border}
                activeOutlineColor={palette.primary}
              />

              <TextInput
                mode="outlined"
                label="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoComplete="password"
                textContentType="password"
                left={<TextInput.Icon icon="lock-outline" />}
                right={
                  <TextInput.Icon
                    icon={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    onPress={() => setShowPassword(!showPassword)}
                  />
                }
                style={styles.input}
                outlineColor={palette.border}
                activeOutlineColor={palette.primary}
                onSubmitEditing={handleLogin}
              />

              {errorMsg ? (
                <HelperText type="error" visible={true} style={styles.errorText}>
                  {errorMsg}
                </HelperText>
              ) : null}

              <View style={styles.optionsRow}>
                <TouchableOpacity
                  style={styles.rememberRow}
                  activeOpacity={0.7}
                  onPress={handleToggleRemember}
                >
                  <Checkbox
                    status={rememberMe ? 'checked' : 'unchecked'}
                    onPress={handleToggleRemember}
                    color={palette.primary}
                  />
                  <Text variant="bodySmall" style={styles.rememberLabel}>
                    Remember password
                  </Text>
                </TouchableOpacity>

                <Button
                  mode="text"
                  compact
                  onPress={() => navigation.navigate('ForgotPassword')}
                  labelStyle={{ fontSize: 13 }}
                >
                  Forgot Password?
                </Button>
              </View>

              <Button
                mode="contained"
                icon="login"
                onPress={handleLogin}
                loading={loading}
                disabled={loading}
                contentStyle={styles.btnContent}
                style={styles.primaryBtn}
              >
                Sign In
              </Button>

              <View style={styles.footerLink}>
                <Text variant="bodySmall" style={{ color: palette.textMuted }}>Don't have an account? </Text>
                <Button mode="text" compact onPress={() => navigation.navigate('Register')}>
                  Create Account
                </Button>
              </View>
            </Surface>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg, height: Platform.OS === 'web' ? '100vh' : '100%' },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: spacing.lg },
  container: { width: '100%', maxWidth: 440, alignSelf: 'center' },
  brand: { alignItems: 'center', marginBottom: spacing.lg },
  brandIcon: { backgroundColor: palette.primary, marginBottom: spacing.md },
  title: { color: palette.text, fontWeight: '800', textAlign: 'center' },
  subtitle: { color: palette.textMuted, marginTop: spacing.xs, textAlign: 'center' },
  card: {
    backgroundColor: palette.surface,
    borderRadius: 24,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#D8E0EB',
    ...softShadow,
  },
  cardTitle: { color: palette.text, fontWeight: '700' },
  cardSubtitle: { color: palette.textMuted, marginBottom: spacing.md, marginTop: 2 },
  input: { marginBottom: spacing.sm, backgroundColor: palette.surfaceAlt },
  errorText: { marginBottom: spacing.xs, fontSize: 13 },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    marginLeft: -8,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rememberLabel: {
    color: palette.text,
    fontWeight: '500',
  },
  btnContent: { height: 48 },
  primaryBtn: { borderRadius: 12 },
  footerLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: spacing.md },
});
