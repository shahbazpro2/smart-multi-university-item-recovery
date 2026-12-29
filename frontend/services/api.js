import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE } from '../config';

const API = axios.create({ baseURL: API_BASE, timeout: 15000 });

API.interceptors.request.use(async (req) => {
  const token = await AsyncStorage.getItem('userToken');
  if (token) {
    req.headers.Authorization = `Bearer ${token}`;
  }
  return req;
});

export default API;
