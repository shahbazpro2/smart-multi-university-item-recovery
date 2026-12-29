import { MD3LightTheme } from 'react-native-paper';

// Smooth, modern Google Material 3 Light Tonal Palette (soft hairlines + diffused shadows)
export const palette = {
  bg: '#F4F7FB',                   // Airy light tonal canvas
  surface: '#FFFFFF',              // Pure white floating cards
  surfaceAlt: '#EEF3F9',           // Soft tonal container / input fill
  border: 'rgba(15, 23, 42, 0.075)', // Smooth modern hairline border
  outline: 'rgba(15, 23, 42, 0.12)',
  primary: '#0B57D0',              // Google Blue
  primaryDark: '#0842A0',
  primarySoft: '#DCE9FF',          // Soft blue pill container
  onPrimarySoft: '#041E49',
  secondary: '#0D652D',            // Emerald green
  secondarySoft: '#D7F2E0',
  danger: '#C62828',
  dangerSoft: '#FCE4E4',
  warning: '#B06000',
  warningSoft: '#FEF3D6',
  success: '#0D652D',
  successSoft: '#D7F2E0',
  text: '#161C24',
  textMuted: '#5C6773',
};

export const softShadow = {
  borderWidth: 1,
  borderColor: palette.border,
  shadowColor: '#0F172A',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.06,
  shadowRadius: 14,
  elevation: 2,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

export const appTheme = {
  ...MD3LightTheme,
  roundness: 18,
  colors: {
    ...MD3LightTheme.colors,
    primary: palette.primary,
    onPrimary: '#FFFFFF',
    primaryContainer: palette.primarySoft,
    onPrimaryContainer: palette.onPrimarySoft,
    secondary: palette.secondary,
    onSecondary: '#FFFFFF',
    secondaryContainer: '#E8EEF6',
    onSecondaryContainer: palette.text,
    tertiary: palette.warning,
    error: palette.danger,
    onError: '#FFFFFF',
    errorContainer: palette.dangerSoft,
    onErrorContainer: '#410E0B',
    background: palette.bg,
    onBackground: palette.text,
    surface: palette.surface,
    onSurface: palette.text,
    surfaceVariant: palette.surfaceAlt,
    onSurfaceVariant: palette.textMuted,
    outline: palette.outline,
    outlineVariant: palette.border,
  },
};
