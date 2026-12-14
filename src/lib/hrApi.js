import axios from 'axios';
import { API_BASE } from './api';

// The HR area has its own login and its own stored token, separate from the leads dashboard's.
const TOKEN_KEY = 'tritorc_hr_token';
const USER_KEY = 'tritorc_hr_user';

const hr = axios.create({ baseURL: `${API_BASE}/api/hr`, timeout: 30000 });

hr.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

hr.interceptors.response.use(
  (r) => r,
  (error) => {
    const url = error.config?.url || '';
    if (error.response?.status === 401 && !url.includes('/auth/login')) {
      hrLogout();
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('tritorc-hr-expired'));
    }
    return Promise.reject(error);
  }
);

export async function hrLogin(email, password) {
  const { data } = await hr.post('/auth/login', { email, password });
  localStorage.setItem(TOKEN_KEY, data.token);
  localStorage.setItem(USER_KEY, JSON.stringify(data.user));
  return data.user;
}

export function hrLogout() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export const hrIsSignedIn = () => typeof window !== 'undefined' && !!localStorage.getItem(TOKEN_KEY);

export function hrUser() {
  try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch { return null; }
}

export const errorText = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';

// A CV or other file as a blob: the browser cannot send the login header from an <iframe> or <a>.
export async function fetchDocument(applicationId, docId, download = false) {
  const res = await hr.get(`/applications/${applicationId}/documents/${docId}${download ? '?download=1' : ''}`, { responseType: 'blob' });
  return res.data;
}

export default hr;
