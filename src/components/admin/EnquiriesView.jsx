"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MessageSquare, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { fetchEnquiries } from "@/lib/api";
import { Badge, Card, Modal, btnGhost, fmtDateTime, inputCls } from "@/components/hr/ui";

// Website enquiries that are not PPC campaign leads: the contact form and call-back requests (TR-C), product enquiries
// (TR-P) and the leads the website chat creates. Chat leads are the rows whose source is "chatbot".
const SOURCES = [["all", "All"], ["chat", "From the chat"], ["contact", "Contact form"], ["product", "Product enquiries"]];
const TONE = { new: "blue", contacted: "amber", qualified: "green", hot: "red", closed: "gray" };

const refOf = (r) => `${r.kind === "product" ? "TR-P" : "TR-C"}${r.id}`;

export default function EnquiriesView() {
  const [rows, setRows] = useState(null);
  const [source, setSource] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);

  const load = useCallback(async () => {
    try {
      const [c, p] = await Promise.all([fetchEnquiries("contact"), fetchEnquiries("product")]);
      const all = [...(c.data || []).map((r) => ({ ...r, kind: "contact" })), ...(p.data || []).map((r) => ({ ...r, kind: "product" }))];
      all.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      setRows(all);
    } catch (e) {
      setRows([]);
      toast.error(e?.response?.data?.error || "Could not load the enquiries.");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => (rows || []).filter((r) => {
    if (source === "chat" && r.source !== "chatbot") return false;
    if (source === "contact" && (r.kind !== "contact" || r.source === "chatbot")) return false;
    if (source === "product" && (r.kind !== "product" || r.source === "chatbot")) return false;
    const t = q.trim().toLowerCase();
    return !t || `${r.full_name} ${r.email} ${r.company} ${r.phone} ${r.message} ${r.product_name || ""}`.toLowerCase().includes(t);
  }), [rows, source, q]);
  const count = (id) => (rows || []).filter((r) => (id === "all" ? true : id === "chat" ? r.source === "chatbot" : r.source !== "chatbot" && r.kind === id)).length;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Enquiries</h1>
          <p className="text-sm text-gray-600">Website forms and leads created by the chat. PPC campaign leads are on the Leads tab.</p>
        </div>
        <button type="button" onClick={load} className={btnGhost}><RefreshCw className="h-4 w-4" />Refresh</button>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Source" className="flex gap-1 rounded-full bg-gray-200 p-1 text-sm font-semibold">
          {SOURCES.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={source === id} onClick={() => setSource(id)}
              className={`rounded-full px-3 py-1 ${source === id ? "bg-white shadow" : "text-gray-600 hover:text-gray-900"}`}>{label} <span className="text-xs text-gray-500">{rows ? count(id) : ""}</span></button>
          ))}
        </div>
        <label className="relative block min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, company, phone or message" aria-label="Search enquiries" className={`${inputCls} pl-8`} />
        </label>
      </div>
      <div className="overflow-x-auto rounded-xl border bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
            <tr><th className="px-3 py-2">Ref</th><th className="px-3 py-2">Name</th><th className="px-3 py-2">Company</th><th className="px-3 py-2">Contact</th><th className="px-3 py-2">Enquiry</th><th className="px-3 py-2">Source</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Received</th></tr>
          </thead>
          <tbody>
            {rows === null && <tr><td colSpan={8} className="px-3 py-6 text-center text-gray-400">Loading…</td></tr>}
            {rows && shown.length === 0 && <tr><td colSpan={8} className="px-3 py-8 text-center text-gray-500">No enquiries match.</td></tr>}
            {shown.map((r) => (
              <tr key={`${r.kind}-${r.id}`} onClick={() => setOpen(r)} className="cursor-pointer border-b last:border-0 hover:bg-gray-50">
                <td className="whitespace-nowrap px-3 py-2 font-semibold">{refOf(r)}</td>
                <td className="px-3 py-2">{r.full_name}</td>
                <td className="px-3 py-2">{r.company && r.company !== "Not provided" ? r.company : "-"}</td>
                <td className="px-3 py-2"><div>{r.email}</div><div className="text-xs text-gray-500">{r.phone && r.phone !== "Not provided" ? r.phone : ""}</div></td>
                <td className="max-w-xs px-3 py-2"><p className="line-clamp-2 break-words text-gray-700">{r.product_name ? `${r.product_name}: ` : ""}{r.message}</p></td>
                <td className="px-3 py-2">{r.source === "chatbot" ? <Badge tone="blue">Chat</Badge> : <Badge>{r.kind === "product" ? "Product form" : "Contact form"}</Badge>}</td>
                <td className="px-3 py-2"><Badge tone={TONE[r.status] || "gray"}>{r.status || "new"}</Badge></td>
                <td className="whitespace-nowrap px-3 py-2 text-xs text-gray-600">{fmtDateTime(r.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open && (
        <Modal title={`${refOf(open)}: ${open.full_name}`} onClose={() => setOpen(null)} wide>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            {[["Email", open.email], ["Phone", open.phone], ["Company", open.company], ["Country", open.location], ["Product", open.product_name], ["Subject", open.subject], ["Status", open.status], ["Received", fmtDateTime(open.created_at)]].filter(([, v]) => v).map(([k, v]) => (
              <div key={k}><dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">{k}</dt><dd className="break-words">{v}</dd></div>
            ))}
          </dl>
          <Card title="Message" className="mt-3"><p className="whitespace-pre-wrap text-sm text-gray-800">{open.message}</p></Card>
          {open.chat_session_id && <p className="mt-3 flex items-center gap-1.5 text-xs text-gray-600"><MessageSquare className="h-3.5 w-3.5" />Created from website chat #{open.chat_session_id}. Open it in the <a className="font-semibold underline" href="/admin/chat">Chat inbox</a> (Ended tab).</p>}
        </Modal>
      )}
    </div>
  );
}
