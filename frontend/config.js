import { Platform } from 'react-native';
import Constants from 'expo-constants';

// Automatically detect the host machine's LAN IP from Expo Metro on mobile,
// and always use localhost on Web.
function resolveHostIp() {
  if (Platform.OS === 'web') return 'localhost';
  const hostUri =
    Constants.expoConfig?.hostUri ||
    Constants.manifest2?.extra?.expoGo?.debuggerHost ||
    Constants.manifest?.debuggerHost ||
    '';
  const detected = hostUri.split(':')[0];
  return detected || '192.168.0.101';
}

const BASE_IP = resolveHostIp();
const PORT = '5001';

export const SERVER_URL = `http://${BASE_IP}:${PORT}`;
export const API_BASE = `${SERVER_URL}/api`;
export const AUTH_URL = `${API_BASE}/auth`;
export const UNIVERSITY_URL = `${API_BASE}/university`;
export const PROFILE_URL = `${API_BASE}/profile`;
