import axios from 'axios';
import { API_BASE } from './api';

// The chat agents' area has its own login and its own stored token, separate from the leads dashboard's and the
// HR area's: one login never opens another.
const TOKEN_KEY = 'tritorc_chat_agent_token';
const USER_KEY = 'tritorc_chat_agent';
// NEXT_PUBLIC_CHAT_API_BASE_URL points only the chat area at a different backend (for example a local one) while the
// rest of the dashboard keeps using NEXT_PUBLIC_API_BASE_URL.
const CHAT_API_BASE = (process.env.NEXT_PUBLIC_CHAT_API_BASE_URL || API_BASE).replace(/\/+$/, '');
const BASE = `${CHAT_API_BASE}/api/chat-admin`;

const chat = axios.create({ baseURL: BASE, timeout: 30000 });

chat.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

chat.interceptors.response.use(
  (r) => r,
  (error) => {
    const url = error.config?.url || '';
    if (error.response?.status === 401 && !url.includes('/auth/login')) {
      chatLogout();
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('tritorc-chat-expired'));
    }
    return Promise.reject(error);
  }
);

export async function chatLogin(email, password) {
  const { data } = await chat.post('/auth/login', { email, password });
  localStorage.setItem(TOKEN_KEY, data.token);
  localStorage.setItem(USER_KEY, JSON.stringify(data.agent));
  return data.agent;
}

export function chatLogout() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export const chatIsSignedIn = () => typeof window !== 'undefined' && !!localStorage.getItem(TOKEN_KEY);
export function storedAgent() {
  try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch { return null; }
}
export const storeAgent = (a) => localStorage.setItem(USER_KEY, JSON.stringify(a));
export const errorText = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';

// Live hints ("the queue changed", "new message in chat N") over server-sent events, read with fetch because the
// login must travel in a header. The stream carries no message text: the portal reads the data when told. It is
// re-opened after any drop; the portal refreshes everything when it reconnects.
export function openAgentStream({ onHint, onState, onExpired }) {
  const controller = new AbortController();
  let stopped = false;
  let delay = 1000;
  (async () => {
    while (!stopped) {
      try {
        const res = await fetch(`${BASE}/stream`, { headers: { Authorization: `Bearer ${localStorage.getItem(TOKEN_KEY)}` }, signal: controller.signal });
        if (res.status === 401) { chatLogout(); onExpired(); return; }
        if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let cut;
          while ((cut = buffer.indexOf('\n\n')) >= 0) {
            const block = buffer.slice(0, cut);
            buffer = buffer.slice(cut + 2);
            let event = '';
            let data = '';
            for (const line of block.split('\n')) {
              if (line.startsWith('event: ')) event = line.slice(7);
              else if (line.startsWith('data: ')) data += line.slice(6);
            }
            if (!event) continue;
            if (event === 'reconnect') { delay = 0; continue; }
            let payload = {};
            try { payload = data ? JSON.parse(data) : {}; } catch { /* ignore */ }
            if (event === 'ready') { delay = 1000; onState(true); }
            onHint(event, payload);
          }
        }
      } catch {
        if (stopped) return;
      }
      if (stopped) return;
      onState(false);
      await new Promise((r) => setTimeout(r, delay));
      delay = Math.min(Math.max(delay * 2, 1000), 15000);
    }
  })();
  return { stop() { stopped = true; controller.abort(); } };
}

export default chat;
