"use client";

import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import Link from "next/link";
import { AlertCircle, ArrowDown, ArrowUp, ArrowUpDown, ExternalLink, RefreshCw } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import api, { fetchPPCStats } from "@/lib/api";
import { presetRange, timeZone, toApiRange } from "@/lib/adminDates";
import { formPath, leadFormUrl } from "@/lib/formUrl";
import DateRangePicker from "./DateRangePicker";

// Which pages the forms were filled on, and how many leads each brought in.
// Website leads (product, contact, distribution) are grouped by the page the form was filled on; PPC landing
// page leads come from the PPC stats. Website leads are read from the newest LIMIT of each type.
const LIMIT = 1000;
const KINDS = [{ key: "product" }, { key: "contact" }, { key: "distribution" }];
const NO_PAGE = "(page not recorded)";


function SortHead({ label, col, sort, onSort, title }) {
  const active = sort.col === col;
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th className="px-3 py-2 text-right font-semibold" aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button onClick={() => onSort(col)} title={title} className="inline-flex items-center gap-1 hover:text-[#D6312F]">
        {label}
        <Icon className="h-3.5 w-3.5" />
      </button>
    </th>
  );
}

export default function FormPerformance({ range: sharedRange = null }) {
  const [ownRange, setRange] = useState(() => presetRange("30d"));
  const range = sharedRange || ownRange;
  const [site, setSite] = useState(null); // { product: [], contact: [], distribution: [], truncated }
  const [ppc, setPpc] = useState(null); // stats.byPage, or [] when PPC is unavailable
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [sort, setSort] = useState({ col: "total", dir: "desc" });

  // Website leads are loaded once (and on retry); the date range is applied below.
  useEffect(() => {
    let alive = true;
    setError("");
    Promise.all(
      KINDS.map((k) =>
        api.get(`/api/${k.key}`, { params: { limit: LIMIT, page: 1 } }).then((res) => ({
          kind: k.key,
          rows: res.data.data || [],
          total: (res.data.pagination && res.data.pagination.total) || 0,
        }))
      )
    )
      .then((parts) => {
        if (!alive) return;
        const next = { truncated: parts.some((p) => p.total > p.rows.length) };
        parts.forEach((p) => (next[p.kind] = p.rows));
        setSite(next);
      })
      .catch((err) => alive && setError(err?.response?.data?.error || err?.response?.data?.message || err.message || "Could not load the leads"));
    return () => {
      alive = false;
    };
  }, [retry]);

  // PPC landing pages: the stats endpoint already groups them by page.
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetchPPCStats({ ...toApiRange(range.from, range.to), tz: timeZone() }, { signal: controller.signal })
      .then((s) => setPpc(s.byPage || []))
      .catch((err) => {
        if (err && err.code === "ERR_CANCELED") return;
        setPpc([]); // the website forms are still worth showing
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [range.from, range.to, retry]);

  const pages = useMemo(() => {
    const pageMap = new Map();
    const add = (page, source, total, sampleUrl) => {
      const e = pageMap.get(page) || { page, source, total: 0, url: "" };
      e.total += total;
      if (!e.url && sampleUrl) e.url = sampleUrl;
      if (e.source !== source && !e.source.includes(source)) e.source += ` + ${source}`;
      pageMap.set(page, e);
    };

    KINDS.forEach((k) => {
      ((site && site[k.key]) || []).forEach((lead) => {
        if (!lead.created_at) return;
        const day = format(new Date(lead.created_at), "yyyy-MM-dd");
        if (day < range.from || day > range.to) return;
        const url = leadFormUrl(lead);
        add(formPath(url) || NO_PAGE, "Website form", 1, url);
      });
    });

    (ppc || []).forEach((r) => add(r.key || NO_PAGE, "PPC landing page", r.total, ""));
    return [...pageMap.values()];
  }, [site, ppc, range.from, range.to]);

  const sortedPages = useMemo(() => {
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...pages].sort((a, b) => (a[sort.col] - b[sort.col]) * dir);
  }, [pages, sort]);

  const onSort = (col) => setSort((s) => (s.col === col ? { col, dir: s.dir === "asc" ? "desc" : "asc" } : { col, dir: "desc" }));
  const ready = site !== null && ppc !== null;

  return (
    <div className="space-y-6">
      {!sharedRange && (
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-black">Form performance</h1>
            <p className="text-sm text-gray-500">Which pages the forms were filled on, and how many leads each brought in.</p>
          </div>
          <DateRangePicker from={range.from} to={range.to} onChange={setRange} />
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" /> {error}
          </span>
          <button onClick={() => setRetry((n) => n + 1)} className="inline-flex items-center gap-1 font-semibold hover:underline">
            <RefreshCw className="h-4 w-4" /> Retry
          </button>
        </div>
      )}

      {!ready ? (
        !error && <Skeleton className="h-64 rounded-xl" />
      ) : (
        <div className={`space-y-6 transition-opacity ${loading ? "opacity-60" : ""}`}>
          <section className="rounded-xl border bg-white shadow-sm">
            <div className="p-4 pb-2">
              <h2 className="font-bold">All form pages</h2>
              <p className="text-xs text-gray-500">The page each form was filled on. Click a column to sort.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-y bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Page</th>
                    <SortHead label="Leads" col="total" sort={sort} onSort={onSort} />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {sortedPages.length === 0 && (
                    <tr>
                      <td colSpan={2} className="py-8 text-center text-gray-400">
                        No leads in this period
                      </td>
                    </tr>
                  )}
                  {sortedPages.map((p) => (
                    <tr key={p.page} className="hover:bg-red-50/40">
                      <td className="max-w-[26rem] px-3 py-2">
                        <div className="flex items-center gap-1.5">
                          {p.source.includes("PPC") && p.page !== NO_PAGE ? (
                            <Link
                              href={`/admin/leads?${new URLSearchParams({ page_name: p.page, from: range.from, to: range.to })}`}
                              className="truncate font-medium hover:text-[#D6312F] hover:underline"
                              title={p.page}
                            >
                              {p.page}
                            </Link>
                          ) : (
                            <span className={`truncate font-medium ${p.page === NO_PAGE ? "text-gray-500" : ""}`} title={p.page}>
                              {p.page}
                            </span>
                          )}
                          {p.url && (
                            <a href={p.url} target="_blank" rel="noopener noreferrer" title="Open the form page" className="shrink-0 text-gray-400 hover:text-[#D6312F]">
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-400">{p.source}</p>
                      </td>
                      <td className="px-3 py-2 text-right font-bold">{p.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="border-t p-3 text-xs text-gray-400">
              {site.truncated && `Website forms count only the newest ${LIMIT} leads of each type. `}
              Website leads are placed by the page link saved with the lead; older leads without one fall under "{NO_PAGE}".
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
