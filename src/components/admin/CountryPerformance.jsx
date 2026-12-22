"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import Link from "next/link";
import { AlertCircle, ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronRight, RefreshCw } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import api, { fetchPPCStats } from "@/lib/api";
import { presetRange, timeZone, toApiRange } from "@/lib/adminDates";
import { findCountryByPhone } from "@/lib/countryDial";
import { formPath, leadFormUrl } from "@/lib/formUrl";
import DateRangePicker from "./DateRangePicker";

// Which countries produce the most leads, and through which pages.
// Website leads (product, contact, distribution) are placed by their saved country, or by the country of their
// phone number; PPC landing page leads come from the PPC stats. Website leads: newest LIMIT of each type.
const LIMIT = 1000;
const KINDS = ["product", "contact", "distribution"];
const UNKNOWN = "Unknown";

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

export default function CountryPerformance({ embedded = false }) {
  const [range, setRange] = useState(() => presetRange("30d"));
  const [site, setSite] = useState(null);
  const [ppc, setPpc] = useState(null); // stats.byCountry
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [sort, setSort] = useState({ col: "total", dir: "desc" });
  const [open, setOpen] = useState(null); // expanded country
  const [ppcPages, setPpcPages] = useState({}); // country -> [{ key, total }]

  useEffect(() => {
    let alive = true;
    setError("");
    Promise.all(
      KINDS.map((kind) =>
        api.get(`/api/${kind}`, { params: { limit: LIMIT, page: 1 } }).then((res) => ({
          kind,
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

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setPpcPages({});
    fetchPPCStats({ ...toApiRange(range.from, range.to), tz: timeZone() }, { signal: controller.signal })
      .then((s) => setPpc(s.byCountry || []))
      .catch((err) => {
        if (err && err.code === "ERR_CANCELED") return;
        setPpc([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [range.from, range.to, retry]);

  // The pages of one country's PPC leads are fetched when its row is opened.
  useEffect(() => {
    if (!open || open === UNKNOWN || ppcPages[open]) return undefined;
    const controller = new AbortController();
    fetchPPCStats({ ...toApiRange(range.from, range.to), tz: timeZone(), country: open }, { signal: controller.signal })
      .then((s) => setPpcPages((m) => ({ ...m, [open]: s.byPage || [] })))
      .catch((err) => {
        if (err && err.code === "ERR_CANCELED") return;
        setPpcPages((m) => ({ ...m, [open]: [] }));
      });
    return () => controller.abort();
  }, [open, range.from, range.to, ppcPages]);

  const countries = useMemo(() => {
    const map = new Map();
    const entry = (name) => {
      if (!map.has(name)) map.set(name, { name, total: 0, pages: new Map() });
      return map.get(name);
    };
    KINDS.forEach((kind) => {
      ((site && site[kind]) || []).forEach((lead) => {
        if (!lead.created_at) return;
        const day = format(new Date(lead.created_at), "yyyy-MM-dd");
        if (day < range.from || day > range.to) return;
        const name = lead.country_name || (findCountryByPhone(lead.phone) || {}).name || UNKNOWN;
        const e = entry(name);
        e.total += 1;
        const page = formPath(leadFormUrl(lead)) || "(page not recorded)";
        const p = e.pages.get(page) || { page, total: 0 };
        p.total += 1;
        e.pages.set(page, p);
      });
    });
    (ppc || []).forEach((r) => {
      const e = entry(r.key || UNKNOWN);
      e.total += r.total;
    });
    return [...map.values()];
  }, [site, ppc, range.from, range.to]);

  const rows = useMemo(() => {
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...countries].sort((a, b) => (a[sort.col] - b[sort.col]) * dir);
  }, [countries, sort]);

  const onSort = (col) => setSort((s) => (s.col === col ? { col, dir: s.dir === "asc" ? "desc" : "asc" } : { col, dir: "desc" }));
  const totalLeads = countries.reduce((n, c) => n + c.total, 0);
  const ready = site !== null && ppc !== null;

  // Pages of the opened country: website leads (already in memory) plus its PPC pages.
  const pagesFor = (c) => {
    const merged = new Map([...c.pages].map(([k, v]) => [k, { ...v }]));
    (ppcPages[c.name] || []).forEach((r) => {
      const p = merged.get(r.key) || { page: r.key, total: 0 };
      p.total += r.total;
      merged.set(r.key, p);
    });
    return [...merged.values()].sort((a, b) => b.total - a.total).slice(0, 8);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          {embedded ? <h2 className="text-xl font-black">Leads by country</h2> : <h1 className="text-2xl font-black">Countries</h1>}
          <p className="text-sm text-gray-500">Which markets send the most leads, and through which pages.</p>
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

      {!ready ? (
        !error && <Skeleton className="h-64 rounded-xl" />
      ) : (
        <section className={`rounded-xl border bg-white shadow-sm transition-opacity ${loading ? "opacity-60" : ""}`}>
          <div className="p-4 pb-2">
            <h2 className="font-bold">By country</h2>
            <p className="text-xs text-gray-500">
              {totalLeads} leads from {countries.length} countries. Click a row to see its top pages.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-y bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Country</th>
                  <SortHead label="Leads" col="total" sort={sort} onSort={onSort} />
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={2} className="py-8 text-center text-gray-400">
                      No leads in this period
                    </td>
                  </tr>
                )}
                {rows.map((c) => {
                  const expanded = open === c.name;
                  return (
                    <Fragment key={c.name}>
                      <tr className="cursor-pointer hover:bg-red-50/40" onClick={() => setOpen(expanded ? null : c.name)}>
                        <td className="px-3 py-2 font-medium">
                          <button className="inline-flex items-center gap-1" aria-expanded={expanded}>
                            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                            {c.name}
                          </button>
                        </td>
                        <td className="px-3 py-2 text-right font-bold">{c.total}</td>
                      </tr>
                      {expanded && (
                        <tr className="bg-gray-50">
                          <td colSpan={2} className="px-6 py-3">
                            <p className="mb-2 text-xs font-bold uppercase text-gray-500">Top pages in {c.name}</p>
                            <ul className="space-y-1 text-sm">
                              {pagesFor(c).map((p) => (
                                <li key={p.page} className="flex justify-between gap-3">
                                  <span className="truncate" title={p.page}>{p.page}</span>
                                  <b className="shrink-0">{p.total}</b>
                                </li>
                              ))}
                            </ul>
                            {c.name !== UNKNOWN && (
                              <Link
                                href={`/admin/leads?${new URLSearchParams({ country: c.name, from: range.from, to: range.to })}`}
                                className="mt-2 inline-block text-xs font-semibold text-[#D6312F] hover:underline"
                              >
                                See the PPC leads from {c.name}
                              </Link>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t p-3 text-xs text-gray-400">
            {site.truncated && `Website forms count only the newest ${LIMIT} leads of each type. `}
            Website leads without a saved country are placed by their phone number's country.
          </p>
        </section>
      )}
    </div>
  );
}
