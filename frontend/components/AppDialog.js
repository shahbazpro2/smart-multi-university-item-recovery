import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Portal, Modal, Text, Button, Avatar } from 'react-native-paper';
import { palette, spacing, softShadow } from '../theme';

const TONE_CONFIG = {
  danger: {
    icon: 'alert-octagon-outline',
    color: palette.danger,
    bg: palette.dangerSoft,
    btnColor: palette.danger,
  },
  warning: {
    icon: 'alert-outline',
    color: palette.warning,
    bg: palette.warningSoft,
    btnColor: palette.warning,
  },
  success: {
    icon: 'check-circle-outline',
    color: palette.success,
    bg: palette.successSoft,
    btnColor: palette.success,
  },
  info: {
    icon: 'information-outline',
    color: palette.primary,
    bg: palette.primarySoft,
    btnColor: palette.primary,
  },
};

export default function AppDialog({
  visible = false,
  tone = 'info',
  title = '',
  message = '',
  confirmLabel = 'OK',
  cancelLabel = null,
  onConfirm,
  onDismiss,
  loading = false,
}) {
  const cfg = TONE_CONFIG[tone] || TONE_CONFIG.info;
  const isConfirm = Boolean(cancelLabel);

  const handleConfirm = () => {
    if (onConfirm) onConfirm();
    else if (onDismiss) onDismiss();
  };

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={loading ? undefined : onDismiss}
        contentContainerStyle={styles.card}
      >
        <View style={styles.iconWrap}>
          <Avatar.Icon
            size={54}
            icon={cfg.icon}
            style={{ backgroundColor: cfg.bg }}
            color={cfg.color}
          />
        </View>

        {title ? (
          <Text variant="titleMedium" style={styles.title}>
            {title}
          </Text>
        ) : null}

        {message ? (
          <Text variant="bodyMedium" style={styles.message}>
            {message}
          </Text>
        ) : null}

        <View style={[styles.actions, !isConfirm && { justifyContent: 'center' }]}>
          {isConfirm && (
            <Button
              mode="outlined"
              onPress={onDismiss}
              disabled={loading}
              style={[styles.btn, { borderColor: '#D8E0EB' }]}
              contentStyle={styles.btnContent}
              textColor={palette.textMuted}
            >
              {cancelLabel}
            </Button>
          )}
          <Button
            mode="contained"
            buttonColor={cfg.btnColor}
            textColor="#FFFFFF"
            onPress={handleConfirm}
            loading={loading}
            disabled={loading}
            style={[styles.btn, !isConfirm && { minWidth: 140 }]}
            contentStyle={styles.btnContent}
          >
            {confirmLabel}
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: palette.surface,
    margin: spacing.lg,
    padding: spacing.lg,
    borderRadius: 26,
    maxWidth: 380,
    width: '90%',
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: '#D8E0EB',
    ...softShadow,
  },
  iconWrap: {
    alignItems: 'center',
    marginBottom: spacing.sm + 4,
  },
  title: {
    color: palette.text,
    fontWeight: '800',
    textAlign: 'center',
    fontSize: 18,
    marginBottom: 6,
  },
  message: {
    color: palette.textMuted,
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: spacing.lg,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  btn: {
    flex: 1,
    borderRadius: 14,
  },
  btnContent: {
    height: 44,
  },
});
