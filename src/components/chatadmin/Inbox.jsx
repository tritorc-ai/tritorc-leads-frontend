"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Clock, Filter, MessageSquare, PhoneCall, Search, X } from "lucide-react";
import { toast } from "sonner";
import chatApi, { errorText } from "@/lib/chatAdminApi";
import { Badge, Empty, btnGhost, inputCls } from "@/components/hr/ui";
import { useChatAdmin } from "./ChatAdminShell";
import Conversation from "./Conversation";

export function waitText(from, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(from).getTime()) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}
const firstLine = (r) => r.visitor_name || r.visitor_email || (r.summary || "").split("\n").find((l) => l.startsWith("Said:"))?.slice(6) || "Website visitor";
const pagePath = (url) => { try { return new URL(url).pathname; } catch { return url || ""; } };

// The colours mean the same everywhere in the inbox: red = a visitor is waiting for a person, green = a person is in the
// chat, blue = the assistant is handling it, purple = a call-back was requested.
export const TONES = {
  needs: { label: "Needs a person", bar: "border-l-red-600", card: "bg-red-50 border-red-200 hover:bg-red-100", pill: "bg-red-600 text-white", chip: "bg-red-600", ring: "ring-red-300" },
  person: { label: "With a person", bar: "border-l-green-600", card: "bg-green-50 border-green-200 hover:bg-green-100", pill: "bg-green-600 text-white", chip: "bg-green-600", ring: "ring-green-300" },
  ai: { label: "With the assistant", bar: "border-l-blue-500", card: "bg-blue-50 border-blue-200 hover:bg-blue-100", pill: "bg-blue-500 text-white", chip: "bg-blue-500", ring: "ring-blue-300" },
  ended: { label: "Ended", bar: "border-l-gray-400", card: "bg-gray-50 border-gray-200 hover:bg-gray-100", pill: "bg-gray-500 text-white", chip: "bg-gray-500", ring: "ring-gray-300" },
  callback: { label: "Call-back", bar: "border-l-purple-600", card: "bg-purple-50 border-purple-200", pill: "bg-purple-600 text-white", chip: "bg-purple-600", ring: "ring-purple-300" },
};

function Row({ r, tone, active, unread, onClick, extra, status }) {
  const t = TONES[tone];
  return (
    <button type="button" onClick={onClick} aria-current={active ? "true" : undefined}
      className={`block w-full rounded-lg border border-l-4 ${t.bar} px-3 py-2 text-left text-sm transition ${t.card} ${active ? `ring-2 ${t.ring}` : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-semibold">{firstLine(r)}</span>
        <span className="flex shrink-0 items-center gap-1.5">
          {unread && <span className="h-2.5 w-2.5 rounded-full bg-[#D6312F]" aria-label="New messages" />}
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${t.pill} ${tone === "needs" ? "animate-pulse" : ""}`}>{status || t.label}</span>
        </span>
      </div>
      <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-gray-600">
        <span className="truncate">{[r.visitor_company, r.visitor_name ? r.visitor_email : null].filter(Boolean).join(" · ") || pagePath(r.page_url) || "—"}</span>
        {extra}
      </div>
      {r.lastVisitorMessage && <p className="mt-1 line-clamp-2 break-words text-xs text-gray-700">&ldquo;{r.lastVisitorMessage}&rdquo;</p>}
      {(r.resolution === "unresolved" || r.lead_ref) && (
        <div className="mt-1 flex flex-wrap gap-1 text-[11px] font-semibold">
          {r.resolution === "unresolved" && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">Not resolved by the assistant</span>}
          {r.lead_ref && <span className="rounded bg-white px-1.5 py-0.5 text-green-800 ring-1 ring-green-300">Lead {r.lead_ref}</span>}
        </div>
      )}
    </button>
  );
}


// ---- filters -------------------------------------------------------------------------------------------------------
// The filters apply to whichever list is open. The live lists are small and filtered in the browser; the ended list is
// filtered by the server (it can hold thousands). They are kept in the page address so a view can be bookmarked or shared.
const EMPTY_FILTERS = { q: "", lead: "", outcome: "", country: "", agent: "", product: "", from: "", to: "" };
const FILTER_KEYS = Object.keys(EMPTY_FILTERS);
const readFilters = () => {
  if (typeof window === "undefined") return EMPTY_FILTERS;
  const p = new URLSearchParams(window.location.search);
  return Object.fromEntries(FILTER_KEYS.map((k) => [k, p.get(k) || ""]));
};
const activeCount = (f, ended) => FILTER_KEYS.filter((k) => k !== "q" && f[k] && (ended || (k !== "from" && k !== "to"))).length;
const matchesLive = (r, f) => {
  const hay = `${r.visitor_name || ""} ${r.visitor_email || ""} ${r.visitor_company || ""} ${r.lastVisitorMessage || ""} ${r.summary || ""}`.toLowerCase();
  if (f.q.trim() && !hay.includes(f.q.trim().toLowerCase())) return false;
  if (f.lead === "yes" && !r.lead_ref) return false;
  if (f.lead === "no" && r.lead_ref) return false;
  if (f.outcome === "none" ? r.resolution : f.outcome && r.resolution !== f.outcome) return false;
  if (f.country && (r.country || "").toLowerCase() !== f.country.toLowerCase()) return false;
  if (f.product && !(r.product_slug || "").toLowerCase().includes(f.product.trim().toLowerCase())) return false;
  if (f.agent === "none" ? r.agent_id : f.agent && String(r.agent_id) !== f.agent) return false;
  return true;
};

function FilterBar({ f, setF, ended, shown, total, countries, agents }) {
  const [open, setOpen] = useState(() => activeCount(f, ended) > 0);
  const n = activeCount(f, ended);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const sel = "w-full rounded-lg border bg-white px-2 py-1.5 text-sm";
  return (
    <div className="mb-3">
      <div className="flex gap-2">
        <label className="relative block min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
          <input value={f.q} onChange={set("q")} placeholder="Search name, email, company or message" aria-label="Search chats"
            className="w-full rounded-lg border bg-white py-2 pl-8 pr-3 text-sm outline-none focus:border-gray-400" />
        </label>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={`${btnGhost} shrink-0`}>
          <Filter className="h-4 w-4" />Filters{n > 0 && <span className="rounded-full bg-[#D6312F] px-1.5 text-xs text-white">{n}</span>}
        </button>
      </div>
      {open && (
        <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg border bg-white p-2.5 text-xs font-semibold text-gray-600">
          <label>Lead<select value={f.lead} onChange={set("lead")} className={sel}><option value="">Any</option><option value="yes">Has a lead</option><option value="no">No lead</option></select></label>
          <label>Assistant outcome<select value={f.outcome} onChange={set("outcome")} className={sel}><option value="">Any</option><option value="resolved">Resolved</option><option value="unresolved">Not resolved</option><option value="none">Not asked</option></select></label>
          <label>Country<select value={f.country} onChange={set("country")} className={sel}><option value="">Any</option>{countries.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          <label>Handled by<select value={f.agent} onChange={set("agent")} className={sel}><option value="">Anyone</option><option value="none">Nobody (assistant only)</option>{agents.map((a) => <option key={a.id} value={String(a.id)}>{a.name}</option>)}</select></label>
          <label className={ended ? "" : "col-span-2"}>Product page<input value={f.product} onChange={set("product")} placeholder="e.g. torque-wrench" className={`${sel} font-normal`} /></label>
          {ended && <span aria-hidden="true" />}
          {ended && <label>Ended from<input type="date" value={f.from} onChange={set("from")} className={`${sel} font-normal`} /></label>}
          {ended && <label>Ended to<input type="date" value={f.to} onChange={set("to")} className={`${sel} font-normal`} /></label>}
        </div>
      )}
      {(n > 0 || f.q) && (
        <p className="mt-1.5 flex items-center justify-between px-1 text-xs text-gray-500" aria-live="polite">
          <span>{total == null ? `${shown} ${shown === 1 ? "chat" : "chats"}` : `${shown} of ${total} chats`}</span>
          <button type="button" onClick={() => setF(EMPTY_FILTERS)} className="inline-flex items-center gap-1 font-semibold text-[#D6312F] hover:underline"><X className="h-3 w-3" />Clear filters</button>
        </p>
      )}
    </div>
  );
}

function Section({ title, count, children }) {
  return (
    <section className="mb-4">
      <h2 className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-gray-500">{title}<span className="rounded-full bg-gray-200 px-2 py-0.5 text-gray-700">{count}</span></h2>
      <div className="space-y-1.5">{children}</div>
    </section>
  );
}

export default function Inbox() {
  const { queue, loaded, agent, setOpenSession, refresh } = useChatAdmin();
  const [selected, setSelected] = useState(null);
  const [seen, setSeen] = useState({});
  const [history, setHistory] = useState(null);
  const [f, setFilters] = useState(readFilters);
  const [agents, setAgents] = useState([]);
  const [tab, setTab] = useState(null); // "ai" | "human"; until the person chooses, the side that needs attention
  const [, tick] = useState(0);

  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 20000); return () => clearInterval(t); }, []);
  const setF = (next) => {
    setFilters(next);
    const p = new URLSearchParams(window.location.search);
    for (const k of FILTER_KEYS) { if (next[k]) p.set(k, next[k]); else p.delete(k); }
    const qs = p.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
  };
  useEffect(() => { chatApi.get("/agents").then((r) => setAgents(r.data.agents || [])).catch(() => {}); }, []);
  useEffect(() => { setOpenSession(selected); return () => setOpenSession(null); }, [selected, setOpenSession]);

  const markSeen = (id) => setSeen((s) => ({ ...s, [id]: new Date().toISOString() }));
  const unread = (r) => r.sessionId !== selected && (!seen[r.sessionId] ? r.accepted_at && r.last_message_at > r.accepted_at : r.last_message_at > seen[r.sessionId]);
  const supervisor = agent?.role === "supervisor";

  // One list, most urgent first: visitors waiting for a person, then chats with a person, then the assistant's chats.
  const allItems = [
    ...queue.waiting.map((r) => ({ ...r, tone: "needs" })),
    ...queue.active.map((r) => ({ ...r, tone: "person" })),
    ...(queue.bot || []).map((r) => ({ ...r, tone: "ai" })),
  ];
  const items = allItems.filter((r) => matchesLive(r, f));
  const counts = { needs: queue.waiting.length, person: queue.active.length, ai: (queue.bot || []).length, callbacks: queue.callbacks.length };
  // Ended chats come from their own list; reloaded while that side is open and as the search changes.
  const endedOpen = tab === "ended";
  useEffect(() => {
    if (!endedOpen) return undefined;
    let live = true;
    const load = async () => {
      try { const params = Object.fromEntries(FILTER_KEYS.filter((k) => f[k].trim()).map((k) => [k, f[k].trim()])); const { data } = await chatApi.get("/history", { params }); if (live) setHistory(data.chats); }
      catch (e) { if (live) { setHistory([]); toast.error(errorText(e)); } }
    };
    const t = setTimeout(load, f.q ? 300 : 0);
    const poll = setInterval(load, 20000);
    return () => { live = false; clearTimeout(t); clearInterval(poll); };
  }, [endedOpen, JSON.stringify(f), queue.waiting.length, queue.active.length, (queue.bot || []).length]);

  const humanCount = counts.needs + counts.person + counts.callbacks;
  const side = tab || (humanCount > 0 ? "human" : "ai");
  const endedBadge = history ? history.length : "·";
  const countries = [...new Set([...allItems, ...(history || [])].map((r) => r.country).filter(Boolean))].sort();
  const liveTotal = allItems.filter((r) => (side === "ai" ? r.tone === "ai" : r.tone !== "ai")).length;
  const aiItems = items.filter((r) => r.tone === "ai");
  const needsItems = items.filter((r) => r.tone === "needs");
  const personItems = items.filter((r) => r.tone === "person");

  const doneCallback = async (c) => {
    try { await chatApi.post(`/callbacks/${c.handoffId}/done`); toast.success("Call-back marked as done"); refresh(); } catch (e) { toast.error(errorText(e)); }
  };

  const list = (
    <div className="h-full overflow-y-auto pr-1">
      {queue.available && !queue.available.available && (
        <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
          {queue.available.open ? "Nobody is online for your team, so visitors are offered a call-back request. Set yourself Online to take chats." : "It is outside the opening hours, so visitors are offered a call-back request."}
        </p>
      )}
      {/* The sliding switch: the assistant's chats on the left, everything that needs or has a person on the right. */}
      <div role="tablist" aria-label="Chats with the assistant or with a person" className="relative mb-4 grid grid-cols-3 rounded-full bg-gray-200 p-1 text-sm font-semibold">
        <span aria-hidden="true" style={{ width: "calc(33.333% - 2.67px)", transform: `translateX(${{ ai: 0, human: 100, ended: 200 }[side]}%)` }} className={`absolute inset-y-1 left-1 rounded-full shadow transition-all duration-300 ease-out ${side === "ai" ? "bg-blue-500" : side === "ended" ? "bg-gray-600" : counts.needs > 0 ? "bg-red-600" : "bg-green-600"}`} />
        {[["ai", "Assistant", counts.ai], ["human", "Human", humanCount], ["ended", "Ended", endedBadge]].map(([id, label, n]) => (
          <button key={id} type="button" role="tab" aria-selected={side === id} onClick={() => setTab(id)}
            className={`relative z-10 flex items-center justify-center gap-2 rounded-full px-3 py-1.5 transition-colors duration-300 ${side === id ? "text-white" : "text-gray-600 hover:text-gray-900"}`}>
            {id === "human" && counts.needs > 0 && side !== "human" && <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" aria-label="Someone is waiting" />}
            {label}
            <span className={`rounded-full px-1.5 text-xs ${side === id ? "bg-white/25" : "bg-white text-gray-700"}`}>{n}</span>
          </button>
        ))}
      </div>

      {side === "ended" ? (
        <div className="mb-4">
          <FilterBar f={f} setF={setF} ended shown={(history || []).length} total={null} countries={countries} agents={agents} />
          <div className="space-y-1.5">
            {history === null && <p className="px-1 text-xs text-gray-400">Loading…</p>}
            {history && history.length === 0 && <p className="px-1 text-xs text-gray-400">{f.q || activeCount(f, true) ? "No ended chat matches." : "No ended chats yet."}</p>}
            {(history || []).map((r) => (
              <Row key={`ended-${r.sessionId}`} r={r} tone="ended" status={r.endedBy === "visitor" ? "Visitor ended" : r.endedBy === "agent" ? "Agent ended" : "Ended"}
                active={selected === r.sessionId} onClick={() => setSelected(r.sessionId)}
                extra={<span className="flex shrink-0 items-center gap-1"><Clock className="h-3 w-3" />{waitText(r.closed_at)} ago{r.handledBy ? ` · ${r.handledBy}` : ""}</span>} />
            ))}
          </div>
        </div>
      ) : side === "ai" ? (
        <div className="mb-4 space-y-1.5">
          <FilterBar f={f} setF={setF} shown={aiItems.length} total={liveTotal} countries={countries} agents={agents} />
          {aiItems.length === 0 && <p className="px-1 text-xs text-gray-400">{f.q || activeCount(f) ? "No chat matches." : "No visitor is chatting with the assistant right now."}</p>}
          {aiItems.map((r) => (
            <Row key={`ai-${r.sessionId}`} r={r} tone="ai" active={selected === r.sessionId} onClick={() => setSelected(r.sessionId)}
              extra={<span className="flex shrink-0 items-center gap-1"><Clock className="h-3 w-3" />{waitText(r.last_message_at)} ago</span>} />
          ))}
        </div>
      ) : (
        <>
          <FilterBar f={f} setF={setF} shown={needsItems.length + personItems.length} total={liveTotal} countries={countries} agents={agents} />
          <Section title="Needs a person" count={needsItems.length}>
            {needsItems.length === 0 && <p className="px-1 text-xs text-gray-400">No one is waiting.</p>}
            {needsItems.map((r) => (
              <Row key={`needs-${r.sessionId}`} r={r} tone="needs" active={selected === r.sessionId} onClick={() => setSelected(r.sessionId)}
                extra={<span className="flex shrink-0 items-center gap-1 font-semibold text-red-700"><Clock className="h-3 w-3" />waiting {waitText(r.requested_at)}</span>} />
            ))}
          </Section>
          <Section title={supervisor ? "With a person" : "My chats"} count={personItems.length}>
            {personItems.length === 0 && <p className="px-1 text-xs text-gray-400">No chats with a person.</p>}
            {personItems.map((r) => (
              <Row key={`person-${r.sessionId}`} r={r} tone="person" active={selected === r.sessionId} unread={unread(r)} onClick={() => setSelected(r.sessionId)}
                extra={<span className="shrink-0 font-medium text-green-800">{r.agentName || ""}</span>} />
            ))}
          </Section>
        </>
      )}
      {side === "human" && <Section title="Call-backs" count={queue.callbacks.length}>
        {queue.callbacks.length === 0 && <p className="px-1 text-xs text-gray-400">No call-back requests.</p>}
        {queue.callbacks.map((c) => (
          <div key={c.handoffId} className="rounded-lg border border-l-4 border-purple-200 border-l-purple-600 bg-purple-50 p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{c.callback.name}</span>
              <Badge tone="amber">{c.callback.ref}</Badge>
            </div>
            <p className="mt-1 break-words text-xs text-gray-600">
              {c.callback.prefers === "phone" && c.callback.phone ? <><PhoneCall className="mr-1 inline h-3 w-3" /><a className="underline" href={`tel:${c.callback.phone}`}>{c.callback.phone}</a></> : <a className="underline" href={`mailto:${c.callback.email}`}>{c.callback.email}</a>}
              {c.callback.time ? ` · ${c.callback.time}` : ""}
            </p>
            {c.callback.message && <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-gray-700">{c.callback.message}</p>}
            <div className="mt-2 flex gap-2">
              <button type="button" className={btnGhost} onClick={() => setSelected(c.sessionId)}>View chat</button>
              <button type="button" className={btnGhost} onClick={() => doneCallback(c)}>Mark done</button>
            </div>
          </div>
        ))}
      </Section>}
    </div>
  );

  if (!loaded) return <div className="h-64 animate-pulse rounded-xl bg-gray-100" />;
  return (
    <div className="grid h-[calc(100dvh-11.5rem)] gap-4 lg:h-[calc(100dvh-9.5rem)] lg:grid-cols-[370px_minmax(0,1fr)]">
      <div className={`${selected ? "hidden lg:block" : ""} min-h-0`}>{list}</div>
      <div className={`${selected ? "" : "hidden lg:flex"} min-h-0 flex-col`}>
        {selected ? (
          <>
            <button type="button" onClick={() => setSelected(null)} className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-gray-600 lg:hidden"><ArrowLeft className="h-4 w-4" />Inbox</button>
            <Conversation key={selected} sessionId={selected} onSeen={markSeen} onLeave={() => setSelected(null)} />
          </>
        ) : (
          <div className="flex h-full items-center justify-center"><Empty><MessageSquare className="mx-auto mb-2 h-6 w-6 text-gray-400" />Choose a chat from the list.</Empty></div>
        )}
      </div>
    </div>
  );
}
