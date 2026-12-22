"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowDown, ArrowUp, ArrowUpDown, RefreshCw } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchPPCStats } from "@/lib/api";
import { presetRange, timeZone, toApiRange } from "@/lib/adminDates";
import DateRangePicker from "./DateRangePicker";
import { LeadsOverTimeChart } from "./Charts";
import FormPerformance from "./FormPerformance";

// Which form pages produce leads.
//
// Conversion rate = leads / visits for a landing page. The visit counts are optional: the backend
// must return `visitsByPage: [{ key: "/in/en/ppc/...", count: 120 }]` from GET /api/ppc/stats.
// Until it does, the Visits and Conversion columns show a dash. Visits are only recorded for
// visitors who accepted analytics cookies, so the rate is an upper bound.

const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null);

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

export default function Analytics() {
  const [range, setRange] = useState(() => presetRange("30d"));
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [sort, setSort] = useState({ col: "leads", dir: "desc" });

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchPPCStats({ ...toApiRange(range.from, range.to), tz: timeZone() }, { signal: controller.signal })
      .then(setStats)
      .catch((err) => {
        if (err && err.code === "ERR_CANCELED") return;
        setError(err?.response?.data?.error || err.message || "Could not load the numbers");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [range.from, range.to, retry]);

  const visitsKnown = !!(stats && Array.isArray(stats.visitsByPage));

  const rows = useMemo(() => {
    if (!stats) return [];
    const visits = new Map((stats.visitsByPage || []).map((v) => [v.key, Number(v.count) || 0]));
    const list = (stats.byPage || []).map((p) => {
      const v = visitsKnown ? visits.get(p.key) ?? 0 : null;
      return {
        key: p.key,
        leads: p.total,
        visits: v,
        conversion: v ? pct(p.total, v) : null,
      };
    });
    const dir = sort.dir === "asc" ? 1 : -1;
    return list.sort((a, b) => {
      const av = a[sort.col];
      const bv = b[sort.col];
      if (av === null && bv === null) return 0;
      if (av === null) return 1; // pages without a value always sink to the bottom
      if (bv === null) return -1;
      return (av - bv) * dir;
    });
  }, [stats, visitsKnown, sort]);

  const onSort = (col) => setSort((s) => (s.col === col ? { col, dir: s.dir === "asc" ? "desc" : "asc" } : { col, dir: "desc" }));
  const leadsLink = (page) => `/admin/leads?${new URLSearchParams({ page_name: page, from: range.from, to: range.to })}`;
  const t = stats && stats.totals;
  const best = rows.find((r) => r.conversion !== null) || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black">Analytics</h1>
          <p className="text-sm text-gray-500">Which form pages bring in leads, and which work better, including website forms.</p>
        </div>
        <DateRangePicker from={range.from} to={range.to} onChange={setRange} />
      </div>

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

      {!stats ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : (
        <div className={`space-y-6 transition-opacity ${loading ? "opacity-60" : ""}`}>
          <section className="rounded-xl border bg-white p-4 shadow-sm">
            <h2 className="font-bold">Leads per day</h2>
            <p className="mb-3 text-xs text-gray-500">{t.total} leads in this period</p>
            <LeadsOverTimeChart data={stats.daily} />
          </section>

          <section className="rounded-xl border bg-white shadow-sm">
            <div className="p-4 pb-2">
              <h2 className="font-bold">Pages compared</h2>
              <p className="text-xs text-gray-500">
                Click a page to see its leads.
                {best && <> Best conversion: <span className="font-semibold">{best.key}</span> at {best.conversion}%.</>}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-y bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Form page</th>
                    <SortHead label="Leads" col="leads" sort={sort} onSort={onSort} />
                    <SortHead label="Visits" col="visits" sort={sort} onSort={onSort} title="Visitors who accepted analytics cookies" />
                    <SortHead label="Conversion" col="conversion" sort={sort} onSort={onSort} title="Leads divided by visits" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-gray-400">
                        No page data yet
                      </td>
                    </tr>
                  )}
                  {rows.map((r) => (
                    <tr key={r.key} className="hover:bg-red-50/40">
                      <td className="max-w-[24rem] px-3 py-2">
                        {r.key === "Unknown" || r.key === "(none)" ? (
                          <span className="text-gray-500">{r.key}</span>
                        ) : (
                          <Link href={leadsLink(r.key)} className="block truncate font-medium hover:text-[#D6312F] hover:underline" title={r.key}>
                            {r.key}
                          </Link>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-bold">{r.leads}</td>
                      <td className="px-3 py-2 text-right">{r.visits === null ? "—" : r.visits}</td>
                      <td className="px-3 py-2 text-right font-semibold">{r.conversion === null ? "—" : `${r.conversion}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="border-t p-3 text-xs text-gray-400">
              {visitsKnown
                ? "Visits and conversion only count visitors who accepted analytics cookies, so the real conversion rate is lower."
                : "Visits and conversion appear once the backend returns visitsByPage from /api/ppc/stats. Until then only leads are shown."}
            </p>
          </section>
        </div>
      )}

      <FormPerformance range={range} />
    </div>
  );
}
