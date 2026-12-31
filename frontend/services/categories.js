import axios from 'axios';
import { API_BASE } from '../config';

export const DEFAULT_CATEGORY_NAMES = [
  'Electronics',
  'Wallets/Bags',
  'Keys',
  'ID/Documents',
  'Clothing',
  'Other',
];

export async function fetchActiveCategoryNames({ includeAll = false } = {}) {
  try {
    const res = await axios.get(`${API_BASE}/categories`, { timeout: 8000 });
    const names = (res.data || []).map((c) => c.name).filter(Boolean);
    const list = names.length > 0 ? names : DEFAULT_CATEGORY_NAMES;
    return includeAll ? ['All', ...list] : list;
  } catch (e) {
    return includeAll ? ['All', ...DEFAULT_CATEGORY_NAMES] : DEFAULT_CATEGORY_NAMES;
  }
}
