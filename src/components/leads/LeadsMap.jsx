"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, MapPin, RefreshCw } from "lucide-react";
import api from "@/lib/axios";
import { findCountryByPhone } from "@/lib/countryDial";
import { locateCountry } from "@/lib/countryGeocode";
import { loadGoogleMaps } from "@/components/admin/googleMaps";

const LIMIT = 1000; // newest leads fetched per lead type
const TYPES = [
  { key: "all", label: "All" },
  { key: "product", label: "Product" },
  { key: "contact", label: "Contact" },
  { key: "distribution", label: "Distribution" },
];
const STATUSES = ["new", "contacted", "qualified", "hot"];
const DEFAULT_CENTER = { lat: 24.7136, lng: 46.6753 };

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Where the old dashboard's leads (contact, product, distribution) came from. These forms have no GPS, so a lead is
// placed by the country of its phone number, shown as one circle per country with the number of leads.
import CountryPerformance from "@/components/admin/CountryPerformance";

export default function LeadsMap({ initialData = null }) {
  const [data, setData] = useState(initialData); // { product: [...], contact: [...], distribution: [...], truncated }
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("");
  const [maps, setMaps] = useState(null);
  const [mapError, setMapError] = useState("");
  const [unplaced, setUnplaced] = useState(0);
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const infoRef = useRef(null);
  const markersRef = useRef([]);

  useEffect(() => {
    if (initialData) return undefined;
    let alive = true;
    setError("");
    Promise.all(
      ["product", "contact", "distribution"].map((kind) =>
        api.get(`/${kind}`, { params: { limit: LIMIT, page: 1 } }).then((res) => ({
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
        setData(next);
      })
      .catch((err) => alive && setError(err?.response?.data?.error || err.message || "Could not load the leads"));
    return () => {
      alive = false;
    };
  }, [retry, initialData]);

  // One entry per country: how many leads, split by type.
  const { countries, withoutCountry, total } = useMemo(() => {
    const byIso = new Map();
    let none = 0;
    let all = 0;
    if (data) {
      ["product", "contact", "distribution"].forEach((kind) => {
        if (type !== "all" && type !== kind) return;
        (data[kind] || []).forEach((lead) => {
          if (status && String(lead.status).toLowerCase() !== status) return;
          all += 1;
          const c = findCountryByPhone(lead.phone);
          if (!c) {
            none += 1;
            return;
          }
          const entry = byIso.get(c.iso) || { iso: c.iso, name: c.name, count: 0, kinds: { product: 0, contact: 0, distribution: 0 } };
          entry.count += 1;
          entry.kinds[kind] += 1;
          byIso.set(c.iso, entry);
        });
      });
    }
    return { countries: [...byIso.values()].sort((a, b) => b.count - a.count), withoutCountry: none, total: all };
  }, [data, type, status]);

  /* ---------- Google Maps ---------- */
  useEffect(() => {
    let alive = true;
    loadGoogleMaps()
      .then((m) => alive && setMaps(m))
      .catch((err) => alive && setMapError(err.message));
    const onAuthFailure = () => setMapError("Google refused the Maps key. Check that it allows this website and the Maps JavaScript API.");
    window.addEventListener("tritorc-maps-auth-failure", onAuthFailure);
    return () => {
      alive = false;
      window.removeEventListener("tritorc-maps-auth-failure", onAuthFailure);
    };
  }, []);

  useEffect(() => {
    if (!maps || !containerRef.current || mapRef.current) return;
    mapRef.current = new maps.Map(containerRef.current, { center: DEFAULT_CENTER, zoom: 3, mapTypeControl: false, streetViewControl: false });
    infoRef.current = new maps.InfoWindow();
  }, [maps]);

  useEffect(() => {
    const map = mapRef.current;
    if (!maps || !map) return undefined;
    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];
    if (infoRef.current) infoRef.current.close();
    let alive = true;
    let missing = 0;
    const bounds = new maps.LatLngBounds();
    let placed = 0;

    Promise.all(
      countries.map(async (c) => {
        const position = await locateCountry(maps, c.iso);
        if (!alive) return;
        if (!position) {
          missing += c.count;
          return;
        }
        const marker = new maps.Marker({
          position,
          map,
          title: `${c.name}: ${plural(c.count, "lead")}`,
          label: { text: String(c.count), color: "#ffffff", fontSize: "12px", fontWeight: "700" },
          icon: {
            path: maps.SymbolPath.CIRCLE,
            scale: 13 + Math.min(12, Math.log2(c.count) * 3),
            fillColor: "#D6312F",
            fillOpacity: 0.8,
            strokeColor: "#ffffff",
            strokeWeight: 2,
          },
        });
        marker.addListener("click", () => {
          const info = infoRef.current;
          if (!info) return;
          // Text nodes only, so nothing a lead typed can inject markup.
          const box = document.createElement("div");
          box.style.cssText = "min-width:180px;color:#111;font-size:12px";
          const title = document.createElement("div");
          title.textContent = c.name;
          title.style.cssText = "font-weight:700;font-size:14px";
          const note = document.createElement("div");
          const parts = ["product", "contact", "distribution"].filter((k) => c.kinds[k]).map((k) => `${c.kinds[k]} ${k}`);
          note.textContent = `${plural(c.count, "lead")} · ${parts.join(", ")}`;
          note.style.cssText = "color:#555;margin-top:2px";
          box.append(title, note);
          info.setContent(box);
          info.open({ map, anchor: marker });
        });
        markersRef.current.push(marker);
        bounds.extend(position);
        placed += 1;
      })
    ).then(() => {
      if (!alive) return;
      setUnplaced(missing);
      if (placed > 1) map.fitBounds(bounds, 48);
      else if (placed === 1) {
        map.setCenter(bounds.getCenter());
        map.setZoom(4);
      }
    });
    return () => {
      alive = false;
    };
  }, [maps, countries]);

  const mapReady = !!maps && !mapError;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-black">Map</h1>
        <p className="text-sm text-gray-500">
          Where leads are from. These forms don&apos;t record a position, so each lead is placed by the country of its phone number.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Lead type">
          {TYPES.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={type === t.key}
              onClick={() => setType(t.key)}
              className={`rounded-full px-3 py-1 text-sm font-semibold transition-colors ${
                type === t.key ? "bg-[#D6312F] text-white" : "border bg-white text-gray-600 hover:bg-gray-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-9 rounded-lg border bg-white px-2 text-sm capitalize"
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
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

      <p className="text-sm text-gray-600" aria-live="polite">
        {!data
          ? "Loading…"
          : `${plural(total - withoutCountry, "lead")} placed in ${plural(countries.length, "country").replace("countrys", "countries")}` +
            (withoutCountry ? `, ${withoutCountry} without a phone country code` : "") +
            (unplaced ? `, ${unplaced} in countries Google could not locate` : "") +
            "."}
        {data && data.truncated && ` Only the newest ${LIMIT} leads of each type were checked.`}
      </p>

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="relative overflow-hidden rounded-xl border bg-white">
          <div ref={containerRef} className="h-[420px] w-full lg:h-[600px]" style={{ display: mapReady ? "block" : "none" }} aria-label="Map of lead countries" />
          {!mapReady && (
            <div className="flex h-[420px] flex-col items-center justify-center gap-2 p-6 text-center lg:h-[600px]">
              <MapPin className="h-10 w-10 text-gray-300" />
              {mapError ? (
                <>
                  <p className="font-semibold text-gray-700">The map can’t be shown</p>
                  <p className="max-w-md text-sm text-gray-500">{mapError}</p>
                  <p className="max-w-md text-xs text-gray-400">
                    Put a Google Maps key (Maps JavaScript API and Geocoding API enabled) in <code>NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> and restart. The list still works.
                  </p>
                </>
              ) : (
                <p className="text-sm text-gray-500">Loading the map…</p>
              )}
            </div>
          )}
        </div>

        <aside className="rounded-xl border bg-white">
          <h2 className="border-b px-4 py-3 text-sm font-bold">Leads by country</h2>
          {countries.length === 0 ? (
            <p className="p-6 text-center text-sm text-gray-400">{data ? "No leads match these filters." : "Loading…"}</p>
          ) : (
            <ul className="max-h-[540px] divide-y overflow-y-auto">
              {countries.map((c) => (
                <li key={c.iso} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{c.name}</span>
                    <span className="block truncate text-xs text-gray-400">
                      {["product", "contact", "distribution"].filter((k) => c.kinds[k]).map((k) => `${c.kinds[k]} ${k}`).join(" · ")}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-sm font-bold text-[#D6312F]">{c.count}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="border-t px-4 py-2 text-xs text-gray-400">
            For exact locations of PPC leads, see the <Link href="/admin/map" className="text-[#D6312F] hover:underline">PPC map</Link>.
          </div>
        </aside>
      </div>

      <div className="pt-4">
        <CountryPerformance embedded />
      </div>
    </div>
  );
}
