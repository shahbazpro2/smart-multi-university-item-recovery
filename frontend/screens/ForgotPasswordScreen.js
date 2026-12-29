import React, { useState } from 'react';
import { View, StyleSheet, Alert, ScrollView, Platform } from 'react-native';
import {
  Appbar, Surface, Text, TextInput, Button, ProgressBar, HelperText, Avatar,
} from 'react-native-paper';
import axios from 'axios';
import { AUTH_URL } from '../config';
import { palette, spacing } from '../theme';

export default function ForgotPasswordScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const showAlert = (heading, msg, onOk) => {
    if (Platform.OS === 'web') {
      window.alert(`${heading}\n\n${msg}`);
      if (onOk) onOk();
    } else {
      Alert.alert(heading, msg, onOk ? [{ text: 'Go to Login', onPress: onOk }] : undefined);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg('');
    if (!email.trim()) {
      setErrorMsg('Please enter your registered university email.');
      return;
    }
    setLoading(true);
    try {
      const res = await axios.post(`${AUTH_URL}/forgot-password`, { email: email.trim() });
      if (res.data.token) setToken(res.data.token);
      setStep(2);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Failed to request reset.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    setErrorMsg('');
    if (!token.trim()) {
      setErrorMsg('Reset token is required.');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await axios.post(`${AUTH_URL}/reset-password`, { token: token.trim(), newPassword });
      showAlert('Password Reset', 'Your password has been updated. Please sign in.', () =>
        navigation.navigate('Login')
      );
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Invalid or expired reset token.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction onPress={() => navigation.navigate('Login')} color={palette.text} />
        <Appbar.Content title="Recover Password" titleStyle={{ color: palette.text, fontWeight: '700' }} />
      </Appbar.Header>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.container}>
          <View style={{ alignItems: 'center', marginBottom: spacing.md }}>
            <Avatar.Icon size={64} icon="key-variant" style={{ backgroundColor: palette.dangerSoft }} color={palette.danger} />
          </View>

          <ProgressBar progress={step === 1 ? 0.5 : 1} color={palette.primary} style={styles.progress} />

          <Surface style={styles.card} elevation={2}>
            {step === 1 ? (
              <>
                <Text variant="titleLarge" style={styles.cardTitle}>Step 1: Verify Email</Text>
                <Text variant="bodySmall" style={styles.cardSub}>
                  Enter your university email to generate a time-limited single-use reset token.
                </Text>

                <TextInput
                  mode="outlined"
                  label="University Email"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  left={<TextInput.Icon icon="email-outline" />}
                  style={styles.input}
                  outlineColor={palette.border}
                />

                {errorMsg ? <HelperText type="error" visible>{errorMsg}</HelperText> : null}

                <Button
                  mode="contained"
                  icon="send-outline"
                  onPress={handleForgotPassword}
                  loading={loading}
                  disabled={loading}
                  contentStyle={{ height: 48 }}
                  style={{ marginTop: spacing.sm, borderRadius: 12 }}
                >
                  Request Reset Token
                </Button>
              </>
            ) : (
              <>
                <Text variant="titleLarge" style={styles.cardTitle}>Step 2: Set New Password</Text>
                <Text variant="bodySmall" style={styles.cardSub}>
                  Enter your reset token and choose a new password.
                </Text>

                <TextInput
                  mode="outlined"
                  label="Reset Token"
                  value={token}
                  onChangeText={setToken}
                  left={<TextInput.Icon icon="key-outline" />}
                  style={styles.input}
                  outlineColor={palette.border}
                />

                <TextInput
                  mode="outlined"
                  label="New Password (min 6 chars)"
                  value={newPassword}
                  onChangeText={setNewPassword}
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

                <TextInput
                  mode="outlined"
                  label="Confirm New Password"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={!showPassword}
                  left={<TextInput.Icon icon="lock-check-outline" />}
                  style={styles.input}
                  outlineColor={palette.border}
                />

                {errorMsg ? <HelperText type="error" visible>{errorMsg}</HelperText> : null}

                <Button
                  mode="contained"
                  icon="check-circle-outline"
                  onPress={handleResetPassword}
                  loading={loading}
                  disabled={loading}
                  contentStyle={{ height: 48 }}
                  style={{ marginTop: spacing.sm, borderRadius: 12 }}
                >
                  Update Password
                </Button>
              </>
            )}
          </Surface>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg, height: Platform.OS === 'web' ? '100vh' : '100%' },
  appbar: { backgroundColor: palette.surface, borderBottomWidth: 1, borderBottomColor: palette.border },
  scroll: { padding: spacing.lg, paddingTop: spacing.xl },
  container: { width: '100%', maxWidth: 440, alignSelf: 'center' },
  progress: { height: 6, borderRadius: 4, marginBottom: spacing.lg, backgroundColor: palette.surfaceAlt },
  card: {
    backgroundColor: palette.surface, borderRadius: 20, padding: spacing.lg,
    borderWidth: 1, borderColor: palette.border,
  },
  cardTitle: { color: palette.text, fontWeight: '700' },
  cardSub: { color: palette.textMuted, marginBottom: spacing.md, marginTop: 2 },
  input: { marginBottom: spacing.sm, backgroundColor: palette.surfaceAlt },
});
