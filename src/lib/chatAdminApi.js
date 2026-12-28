import axios from 'axios';
import { API_BASE } from './api';
import { getToken, logout as dashboardLogout } from './auth';

// The chat inbox is a tab of the leads dashboard and signs in with the dashboard login: the dashboard token is
// exchanged once for a chat token (POST /auth/sso), kept apart from the dashboard's own token and sent only to the
// chat endpoints.
const TOKEN_KEY = 'tritorc_chat_agent_token';
const USER_KEY = 'tritorc_chat_agent';
// NEXT_PUBLIC_CHAT_API_BASE_URL points only the chat area at a different backend (for example a local one) while the
// rest of the dashboard keeps using NEXT_PUBLIC_API_BASE_URL.
// The value "auto" (local testing only) means "port 4200 on whichever host this page was opened on".
const configured = () => (process.env.NEXT_PUBLIC_CHAT_API_BASE_URL || API_BASE).replace(/\/+$/, '');
const origin = () => (configured() === 'auto' && typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname}:4200` : configured());
const base = () => `${origin()}/api/chat-admin`;

// True when the chat area is pointed at a different backend than the dashboard (local testing). Then a 401 from the chat
// backend only means it does not know this dashboard login; the dashboard login itself is still good.
export const chatUsesOwnBackend = () => origin() !== API_BASE.replace(/\/+$/, '');

const chat = axios.create({ timeout: 30000 });

chat.interceptors.request.use((config) => {
  config.baseURL = base();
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
    if (error.response?.status === 401 && !url.includes('/auth/sso')) {
      chatLogout();
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('tritorc-chat-expired'));
    }
    return Promise.reject(error);
  }
);

// Exchanges the dashboard login for a chat login. 401 = the dashboard login has lapsed, 403 = this dashboard role (or
// this person's chat access) cannot answer chats.
export async function chatSso() {
  const { data } = await axios.post(`${base()}/auth/sso`, null, { headers: { Authorization: `Bearer ${getToken()}` }, timeout: 30000 });
  localStorage.setItem(TOKEN_KEY, data.token);
  localStorage.setItem(USER_KEY, JSON.stringify(data.agent));
  return data.agent;
}

// The dashboard login itself has ended: clear it and let the dashboard show its own login.
export function endDashboardSession() {
  dashboardLogout();
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('tritorc-auth-expired'));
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
        const res = await fetch(`${base()}/stream`, { headers: { Authorization: `Bearer ${localStorage.getItem(TOKEN_KEY)}` }, signal: controller.signal });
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
