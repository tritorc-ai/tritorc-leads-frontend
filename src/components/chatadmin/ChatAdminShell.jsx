"use client";

// Login gate, top bar and the shared live data of the chat agents' area: the queue, the agent's presence and the
// alerts (sound, desktop notification, tab title). Screens read it with useChatAdmin().
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, BellOff, Loader2, LogOut } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import chatApi, { chatIsSignedIn, chatLogin, chatLogout, errorText, openAgentStream, storeAgent, storedAgent } from "@/lib/chatAdminApi";

const Ctx = createContext(null);
export const useChatAdmin = () => useContext(Ctx);

const NAV = [
  { href: "/chat-admin", label: "Inbox", exact: true },
  { href: "/chat-admin/settings", label: "Settings" },
];
const PRESENCE = [
  { value: "online", label: "Online", dot: "bg-green-500" },
  { value: "away", label: "Away", dot: "bg-amber-500" },
  { value: "offline", label: "Offline", dot: "bg-gray-400" },
];

function Login({ notice, onSuccess }) {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    setLoading(true);
    setError("");
    try {
      await chatLogin(f.email, f.password);
      onSuccess();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-xl">
        <p className="text-center text-sm font-bold tracking-widest text-[#D6312F]">TRITORC</p>
        <h1 className="mb-6 text-center text-2xl font-black">Chat inbox</h1>
        {notice && !error && <p role="status" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{notice}</p>}
        <label className="sr-only" htmlFor="chat-email">Email</label>
        <input id="chat-email" name="email" type="email" placeholder="Email" autoComplete="username" required className="mb-3 w-full rounded-lg border px-4 py-3 caret-black" />
        <label className="sr-only" htmlFor="chat-password">Password</label>
        <input id="chat-password" name="password" type="password" placeholder="Password" autoComplete="current-password" required className="mb-4 w-full rounded-lg border px-4 py-3 caret-black" />
        {error && <p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
        <button disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#D6312F] py-3 font-bold text-white hover:bg-[#b72826] disabled:opacity-60">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}Log in
        </button>
      </form>
    </div>
  );
}

// Two short tones. Browsers only allow sound after the agent has clicked something on the page, which logging in is.
function beep() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    [0, 0.18].forEach((at, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = i ? 1046 : 784;
      g.gain.value = 0.08;
      o.connect(g);
      g.connect(ctx.destination);
      o.start(ctx.currentTime + at);
      o.stop(ctx.currentTime + at + 0.14);
    });
    setTimeout(() => ctx.close(), 800);
  } catch { /* no audio: the other alerts still work */ }
}

function Shell({ children, initial, onLogout }) {
  const pathname = usePathname();
  const [agent, setAgent] = useState(initial);
  const [queue, setQueue] = useState({ waiting: [], active: [], callbacks: [], available: null });
  const [connected, setConnected] = useState(false);
  const [alertsOn, setAlertsOn] = useState(() => (typeof window !== "undefined" ? localStorage.getItem("tritorc_chat_alerts") !== "off" : true));
  const [loaded, setLoaded] = useState(false);

  const openSession = useRef(null);
  const listeners = useRef(new Set());
  const known = useRef(null); // ids of waiting chats the agent has already been told about
  const alertsRef = useRef(alertsOn);
  alertsRef.current = alertsOn;
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const timer = useRef(null);

  const notify = useCallback((title, body) => {
    if (!alertsRef.current) return;
    beep();
    try {
      if (document.hidden && "Notification" in window && Notification.permission === "granted") new Notification(title, { body, tag: "tritorc-chat" });
    } catch { /* ignore */ }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const { data } = await chatApi.get("/queue");
      setQueue(data);
      setAgent((a) => (a ? { ...a, ...data.me } : data.me));
      storeAgent(data.me);
      const ids = new Set(data.waiting.map((w) => w.sessionId));
      if (known.current) {
        const fresh = data.waiting.filter((w) => !known.current.has(w.sessionId));
        if (fresh.length) notify("New chat waiting", fresh[0].visitor_name || fresh[0].summary?.split("\n")[0] || "A visitor wants to talk to the team");
      }
      known.current = ids;
      setLoaded(true);
    } catch { /* a 401 ends the session through the interceptor; other errors retry on the next hint */ }
  }, [notify]);

  const refreshSoon = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(refresh, 250);
  }, [refresh]);

  useEffect(() => {
    refresh();
    const stream = openAgentStream({
      onState: (ok) => { setConnected(ok); if (ok) refresh(); },
      onExpired: onLogout,
      onHint: (event, payload) => {
        if (event === "queue" || event === "message") refreshSoon();
        if (event === "message") {
          const mine = queueRef.current.active.some((c) => c.sessionId === payload.sessionId);
          if (mine && (document.hidden || openSession.current !== payload.sessionId)) notify("New message", "A visitor replied in one of your chats");
          listeners.current.forEach((fn) => fn(payload));
        }
      },
    });
    const poll = setInterval(refresh, 30000); // a safety net if a hint is ever missed
    return () => { stream.stop(); clearInterval(poll); clearTimeout(timer.current); };
  }, [refresh, refreshSoon, notify, onLogout]);

  // The tab title shows how many chats are waiting.
  useEffect(() => {
    const n = queue.waiting.length;
    document.title = n ? `(${n}) Chat inbox · Tritorc` : "Chat inbox · Tritorc";
  }, [queue.waiting.length]);

  const setPresence = async (presence) => {
    try {
      await chatApi.post("/presence", { presence });
      setAgent((a) => ({ ...a, presence }));
      refresh();
    } catch (e) { /* shown by the caller's toast, if any */ }
  };

  const toggleAlerts = async () => {
    const next = !alertsOn;
    setAlertsOn(next);
    localStorage.setItem("tritorc_chat_alerts", next ? "on" : "off");
    if (next && "Notification" in window && Notification.permission === "default") { try { await Notification.requestPermission(); } catch { /* ignore */ } }
    if (next) beep();
  };

  const value = useMemo(() => ({
    agent, queue, connected, loaded, refresh,
    setOpenSession: (id) => { openSession.current = id; },
    subscribe: (fn) => { listeners.current.add(fn); return () => listeners.current.delete(fn); },
  }), [agent, queue, connected, loaded, refresh]);

  const presence = PRESENCE.find((p) => p.value === agent?.presence) || PRESENCE[2];
  return (
    <Ctx.Provider value={value}>
      <div className="min-h-screen bg-gray-50 text-gray-900">
        <header className="sticky top-0 z-30 border-b bg-white">
          <div className="mx-auto flex min-h-14 max-w-[110rem] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5 md:px-6">
            <Link href="/chat-admin" className="flex items-baseline gap-2">
              <span className="text-sm font-black tracking-widest text-[#D6312F]">TRITORC</span>
              <span className="hidden text-sm font-semibold text-gray-500 sm:inline">Chat</span>
            </Link>
            <nav className="flex items-center gap-1" aria-label="Chat sections">
              {NAV.map((item) => {
                const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
                return (
                  <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
                    className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold ${active ? "bg-red-50 text-[#D6312F]" : "text-gray-600 hover:bg-gray-100"}`}>
                    {item.label}
                    {item.exact && queue.waiting.length > 0 && <span className="ml-1.5 rounded-full bg-[#D6312F] px-1.5 py-0.5 text-xs text-white">{queue.waiting.length}</span>}
                  </Link>
                );
              })}
            </nav>
            <div className="ml-auto flex items-center gap-2">
              {!connected && <span className="hidden rounded-full bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800 sm:inline">Reconnecting…</span>}
              <label className="flex items-center gap-1.5 text-sm">
                <span className={`h-2.5 w-2.5 rounded-full ${presence.dot}`} aria-hidden="true" />
                <span className="sr-only">Your status</span>
                <select value={agent?.presence || "offline"} onChange={(e) => setPresence(e.target.value)} className="rounded-lg border bg-white px-2 py-1 text-sm font-semibold">
                  {PRESENCE.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
              </label>
              <button onClick={toggleAlerts} aria-pressed={alertsOn} aria-label={alertsOn ? "Turn alerts off" : "Turn alerts on"} title={alertsOn ? "Alerts on" : "Alerts off"}
                className="rounded-lg p-2 text-gray-600 hover:bg-gray-100">{alertsOn ? <Bell className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}</button>
              <div className="hidden text-right leading-tight md:block">
                <p className="text-sm font-semibold">{agent?.name || "Signed in"}</p>
                <p className="text-xs capitalize text-gray-500">{agent?.role}</p>
              </div>
              <button onClick={() => { chatApi.post("/presence", { presence: "offline" }).catch(() => {}).finally(onLogout); }} aria-label="Log out" title="Log out"
                className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 hover:text-[#D6312F]"><LogOut className="h-5 w-5" /></button>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-[110rem] px-4 py-4 md:px-6">{children}</main>
        <Toaster richColors position="top-right" />
      </div>
    </Ctx.Provider>
  );
}

export default function ChatAdminShell({ children }) {
  const [authed, setAuthed] = useState(null);
  const [initial, setInitial] = useState(null);
  const [notice, setNotice] = useState("");

  const logout = useCallback((message) => {
    chatLogout();
    setAuthed(false);
    setInitial(null);
    if (typeof message === "string") setNotice(message);
  }, []);
  const handleLogout = useCallback(() => logout(), [logout]);

  useEffect(() => {
    setAuthed(chatIsSignedIn());
    setInitial(storedAgent());
    const expired = () => { setAuthed(false); setInitial(null); setNotice("Your session ended. Please log in again."); };
    window.addEventListener("tritorc-chat-expired", expired);
    return () => window.removeEventListener("tritorc-chat-expired", expired);
  }, []);

  if (authed === null) return <div className="min-h-screen bg-gray-100" />;
  if (!authed) return <><Login notice={notice} onSuccess={() => { setNotice(""); setInitial(storedAgent()); setAuthed(true); }} /><Toaster /></>;
  return <Shell initial={initial} onLogout={handleLogout}>{children}</Shell>;
}
