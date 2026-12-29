import { Platform } from 'react-native';
import Constants from 'expo-constants';

// Deployed Vercel Production Backend URL
const PRODUCTION_SERVER_URL = 'https://smart-multi-university-item-recover.vercel.app';

// Set to true only if you want to point to a local backend on port 5001
const USE_LOCAL_BACKEND = false;

function resolveLocalUrl() {
  if (Platform.OS === 'web') return 'http://localhost:5001';
  const hostUri =
    Constants.expoConfig?.hostUri ||
    Constants.manifest2?.extra?.expoGo?.debuggerHost ||
    Constants.manifest?.debuggerHost ||
    '';
  const detected = hostUri.split(':')[0] || '192.168.0.101';
  return `http://${detected}:5001`;
}

export const SERVER_URL = USE_LOCAL_BACKEND ? resolveLocalUrl() : PRODUCTION_SERVER_URL;
export const API_BASE = `${SERVER_URL}/api`;
export const AUTH_URL = `${API_BASE}/auth`;
export const UNIVERSITY_URL = `${API_BASE}/university`;
export const PROFILE_URL = `${API_BASE}/profile`;
