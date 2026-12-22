"use client";

import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ExternalLink, MapPin, RefreshCw } from "lucide-react";
import { fetchPPCFacets, fetchPPCMap, fetchVisitMap } from "@/lib/api";
import { ago } from "@/lib/adminDates";
import { toApiParams, useLeadFilters } from "@/lib/useLeadFilters";
import { COUNTRY_CENTERS } from "@/lib/countryCenters";
import { AdminContext } from "./context";
import LeadsToolbar from "./LeadsToolbar";
import { STATUSES, statusInfo } from "./status";
import { loadGoogleMaps } from "./googleMaps";

const DEFAULT_CENTER = { lat: 24.7136, lng: 46.6753 }; // Riyadh, until there are leads to fit
const LIST_LIMIT = 200;

const placeOf = (p) => [p.city, p.region, p.place_country || p.country].filter(Boolean).join(", ") || p.country || "Location shared";

import CountryPerformance from "./CountryPerformance";

export default function MapView() {
  const router = useRouter();
  const { refreshKey } = useContext(AdminContext);
  const { filters, setFilters } = useLeadFilters();
  const [data, setData] = useState({ points: [], countries: [], scanned: 0, withLocation: 0, countryOnly: 0, truncated: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [showVisitors, setShowVisitors] = useState(false);
  const [visits, setVisits] = useState({ points: [], countries: [], total: 0 });
  const [facets, setFacets] = useState({ countries: [], campaigns: [], pages: [] });
  const [maps, setMaps] = useState(null); // the google.maps namespace once loaded
  const [mapError, setMapError] = useState("");
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const infoRef = useRef(null);
  const markersRef = useRef(new Map()); // lead id -> marker
  const filtersKey = JSON.stringify(filters);

  /* ---------- data ---------- */
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const { page, ...rest } = filters; // the map shows every match, not one page
    fetchPPCMap(toApiParams(rest), { signal: controller.signal })
      .then(setData)
      .catch((err) => {
        if (err && err.code === "ERR_CANCELED") return;
        setError(err?.response?.data?.error || err.message || "Could not load the map data");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtersKey, refreshKey, retry]);

  useEffect(() => {
    fetchPPCFacets()
      .then(setFacets)
      .catch(() => {});
  }, [refreshKey]);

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
    mapRef.current = new maps.Map(containerRef.current, {
      center: DEFAULT_CENTER,
      zoom: 4,
      mapTypeControl: false,
      streetViewControl: false,
    });
    infoRef.current = new maps.InfoWindow();
  }, [maps]);

  // The popup is built from text nodes only, so a lead's name can never inject markup.
  const openInfo = useCallback(
    (point) => {
      const marker = markersRef.current.get(point.id);
      const map = mapRef.current;
      const info = infoRef.current;
      if (!marker || !map || !info) return;
      const box = document.createElement("div");
      box.style.cssText = "min-width:200px;max-width:260px;color:#111;font-size:12px";
      const line = (text, css) => {
        const el = document.createElement("div");
        el.textContent = text;
        el.style.cssText = css || "";
        box.appendChild(el);
      };
      line(point.name, "font-weight:700;font-size:14px");
      if (point.company) line(point.company, "color:#555");
      line(`${statusInfo(point.status).label} · ${ago(point.created_at)}`, "margin-top:4px");
      line(placeOf(point), "color:#555");
      const button = document.createElement("button");
      button.textContent = "Open lead";
      button.style.cssText = "margin-top:8px;padding:4px 10px;border:0;border-radius:6px;background:#D6312F;color:#fff;font-weight:600;font-size:12px;cursor:pointer";
      button.onclick = () => router.push(`/admin/leads?${new URLSearchParams({ q: point.email, open: String(point.id) })}`);
      box.appendChild(button);
      info.setContent(box);
      info.open({ map, anchor: marker });
    },
    [router]
  );

  useEffect(() => {
    const map = mapRef.current;
    if (!maps || !map) return;
    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = new Map();
    if (infoRef.current) infoRef.current.close();

    const bounds = new maps.LatLngBounds();
    data.points.forEach((p) => {
      const position = { lat: p.latitude, lng: p.longitude };
      const marker = new maps.Marker({
        position,
        map,
        title: `${p.name} · ${placeOf(p)}`,
        icon: {
          path: maps.SymbolPath.CIRCLE,
          scale: 8,
          fillColor: statusInfo(p.status).color,
          fillOpacity: 0.95,
          strokeColor: "#ffffff",
          strokeWeight: 2,
        },
      });
      marker.addListener("click", () => openInfo(p));
      markersRef.current.set(p.id, marker);
      bounds.extend(position);
    });

    if (data.points.length === 1) {
      map.setCenter({ lat: data.points[0].latitude, lng: data.points[0].longitude });
      map.setZoom(11);
    } else if (data.points.length > 1) {
      map.fitBounds(bounds, 48);
    }
  }, [maps, data.points, openInfo]);

  // Leads with no GPS are shown once per country (where the request came from, else the phone's
  // country). A country's position comes from Google's Geocoder and is cached for the session.
  // Only real answers are cached ("OK" or "ZERO_RESULTS"). A rate-limit or network failure is retried a few
  // times and, if it still fails, not remembered, so that country can appear on the next load.
  // Lookups already running for a country are shared, and at most a few run at once.
  const countryPosRef = useRef(new Map()); // ISO code -> { lat, lng } | null
  const countryPendingRef = useRef(new Map()); // ISO code -> Promise
  const geocodeQueue = useRef({ active: 0, waiting: [] });
  const locateCountry = useCallback(
    (code) => {
      if (COUNTRY_CENTERS[code]) return Promise.resolve(COUNTRY_CENTERS[code]); // built in: no Geocoding API needed
      if (countryPosRef.current.has(code)) return Promise.resolve(countryPosRef.current.get(code));
      if (countryPendingRef.current.has(code)) return countryPendingRef.current.get(code);
      const geocoder = new maps.Geocoder();
      const queue = geocodeQueue.current;
      const MAX_PARALLEL = 3;
      const acquire = () =>
        new Promise((go) => {
          if (queue.active < MAX_PARALLEL) {
            queue.active += 1;
            go();
          } else queue.waiting.push(go);
        });
      const release = () => {
        const next = queue.waiting.shift();
        if (next) next();
        else queue.active -= 1;
      };
      const once = () =>
        new Promise((resolve) => {
          geocoder.geocode({ componentRestrictions: { country: code } }, (results, status) => resolve({ results, status }));
        });
      const promise = (async () => {
        await acquire();
        try {
          let res = await once();
          for (let attempt = 1; res.status === "OVER_QUERY_LIMIT" && attempt <= 3; attempt++) {
            await new Promise((r) => setTimeout(r, 500 * attempt));
            res = await once();
          }
          if (res.status === "OK" && res.results && res.results[0]) {
            const loc = res.results[0].geometry.location;
            const pos = { lat: loc.lat(), lng: loc.lng() };
            countryPosRef.current.set(code, pos);
            return pos;
          }
          if (res.status === "ZERO_RESULTS") countryPosRef.current.set(code, null);
          return null;
        } finally {
          release();
          countryPendingRef.current.delete(code);
        }
      })();
      countryPendingRef.current.set(code, promise);
      return promise;
    },
    [maps]
  );
  const countryMarkersRef = useRef([]);
  useEffect(() => {
    const map = mapRef.current;
    if (!maps || !map) return;
    countryMarkersRef.current.forEach((m) => m.setMap(null));
    countryMarkersRef.current = [];
    const countries = data.countries || [];
    if (!countries.length) return;
    let alive = true;

    countries.forEach(async (c) => {
      const position = await locateCountry(c.code);
      if (!alive || !position) return;
      const marker = new maps.Marker({
        position,
        map,
        title: `${c.name || c.code}: ${c.count} lead${c.count === 1 ? "" : "s"} (country only)`,
        label: { text: String(c.count), color: "#ffffff", fontSize: "12px", fontWeight: "700" },
        icon: {
          path: maps.SymbolPath.CIRCLE,
          scale: 14 + Math.min(10, Math.log2(c.count) * 3),
          fillColor: "#6b7280",
          fillOpacity: 0.7,
          strokeColor: "#ffffff",
          strokeWeight: 2,
        },
      });
      marker.addListener("click", () => {
        const info = infoRef.current;
        if (!info) return;
        const box = document.createElement("div");
        box.style.cssText = "min-width:180px;color:#111;font-size:12px";
        const title = document.createElement("div");
        title.textContent = c.name || c.code;
        title.style.cssText = "font-weight:700;font-size:14px";
        const note = document.createElement("div");
        note.textContent = `${c.count} lead${c.count === 1 ? "" : "s"} · country only, no exact location`;
        note.style.cssText = "color:#555;margin-top:2px";
        box.append(title, note);
        const button = document.createElement("button");
        button.textContent = "View leads";
        button.style.cssText = "margin-top:8px;padding:4px 10px;border:0;border-radius:6px;background:#D6312F;color:#fff;font-weight:600;font-size:12px;cursor:pointer";
        button.onclick = () => router.push(`/admin/leads?${new URLSearchParams({ country: c.name || c.code })}`);
        box.appendChild(button);
        info.setContent(box);
        info.open({ map, anchor: marker });
      });
      countryMarkersRef.current.push(marker);
    });
    return () => {
      alive = false;
    };
  }, [maps, data.countries, router, locateCountry]);

  // Optional layer: consented visitors, including people who never sent a form (blue).
  const visitMarkersRef = useRef([]);
  useEffect(() => {
    if (!showVisitors) {
      setVisits({ points: [], countries: [], total: 0 });
      return;
    }
    const controller = new AbortController();
    fetchVisitMap({ from: filters.from, to: filters.to }, { signal: controller.signal })
      .then(setVisits)
      .catch(() => {});
    return () => controller.abort();
  }, [showVisitors, filters.from, filters.to, refreshKey]);

  useEffect(() => {
    const map = mapRef.current;
    visitMarkersRef.current.forEach((m) => m.setMap(null));
    visitMarkersRef.current = [];
    if (!maps || !map || !showVisitors) return;
    let alive = true;
    const dot = (position, title, scale, label) => {
      const marker = new maps.Marker({
        position,
        map,
        title,
        label: label ? { text: String(label), color: "#ffffff", fontSize: "11px", fontWeight: "700" } : undefined,
        icon: { path: maps.SymbolPath.CIRCLE, scale, fillColor: "#2563eb", fillOpacity: 0.5, strokeColor: "#ffffff", strokeWeight: 1.5 },
        zIndex: 1,
      });
      visitMarkersRef.current.push(marker);
    };
    visits.points.forEach((p) =>
      dot({ lat: p.latitude, lng: p.longitude }, `Visitor · ${p.country || "location shared"} · ${p.landing_page || ""}`, 5)
    );
    visits.countries.forEach(async (c) => {
      const position = await locateCountry(c.code);
      if (alive && position) {
        dot(position, `${c.code}: ${c.count} visitor${c.count === 1 ? "" : "s"} (country only)`, 12 + Math.min(10, Math.log2(c.count) * 3), c.count);
      }
    });
    return () => {
      alive = false;
    };
  }, [maps, showVisitors, visits, locateCountry]);

  const focusLead = (point) => {
    const map = mapRef.current;
    if (map && markersRef.current.has(point.id) && !mapError) {
      map.panTo({ lat: point.latitude, lng: point.longitude });
      if ((map.getZoom() || 0) < 10) map.setZoom(10);
      openInfo(point);
    } else {
      router.push(`/admin/leads?${new URLSearchParams({ q: point.email, open: String(point.id) })}`);
    }
  };

  const counts = STATUSES.filter((s) => s.value !== "spam").map((s) => ({
    ...s,
    count: data.points.filter((p) => String(p.status).toLowerCase() === s.value).length,
  }));
  const mapReady = !!maps && !mapError;
  const visible = data.points.slice(0, LIST_LIMIT);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-black">Map</h1>
        <p className="text-sm text-gray-500">
          Where leads were when they sent their enquiry. Coloured dots are exact locations the visitor shared; grey
          numbered circles are leads known only by country.
        </p>
      </div>

      <LeadsToolbar filters={filters} setFilters={setFilters} facets={facets} canExport={false} />

      <label className="flex w-fit items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={showVisitors} onChange={(e) => setShowVisitors(e.target.checked)} />
        Also show visitors who accepted analytics cookies (blue)
        {showVisitors && <span className="text-xs text-gray-400">{visits.total} in this period</span>}
      </label>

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
        {loading && data.scanned === 0
          ? "Loading…"
          : `${data.withLocation} of ${data.scanned} leads in this view shared an exact location` +
            (data.countryOnly ? `, ${data.countryOnly} more are shown by country.` : ".")}
        {data.truncated && " Only the newest 5,000 leads were checked."}
      </p>

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="relative overflow-hidden rounded-xl border bg-white">
          <div
            ref={containerRef}
            className="h-[420px] w-full lg:h-[600px]"
            style={{ display: mapReady ? "block" : "none" }}
            aria-label="Map of lead locations"
          />

          {!mapReady && (
            <div className="flex h-[420px] flex-col items-center justify-center gap-2 p-6 text-center lg:h-[600px]">
              <MapPin className="h-10 w-10 text-gray-300" />
              {mapError ? (
                <>
                  <p className="font-semibold text-gray-700">The map can’t be shown</p>
                  <p className="max-w-md text-sm text-gray-500">{mapError}</p>
                  <p className="max-w-md text-xs text-gray-400">
                    To turn it on, put a Google Maps key (Maps JavaScript API enabled, allowed for this site) in{" "}
                    <code>NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> and restart. The list still works.
                  </p>
                </>
              ) : (
                <p className="text-sm text-gray-500">Loading the map…</p>
              )}
            </div>
          )}

          {mapReady && (
            <ul className="absolute bottom-3 left-3 flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-white/95 px-3 py-2 text-xs shadow">
              {counts.map((s) => (
                <li key={s.value} className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                  {s.label} {s.count}
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside className="rounded-xl border bg-white">
          <h2 className="border-b px-4 py-3 text-sm font-bold">Leads with a location</h2>
          {visible.length === 0 ? (
            <p className="p-6 text-center text-sm text-gray-400">
              {loading ? "Loading…" : "No leads with a location match these filters."}
            </p>
          ) : (
            <ul className="max-h-[540px] divide-y overflow-y-auto">
              {visible.map((p) => (
                <li key={p.id}>
                  <button onClick={() => focusLead(p)} className="flex w-full items-start gap-2 px-4 py-3 text-left hover:bg-gray-50">
                    <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: statusInfo(p.status).color }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{p.name}</span>
                      <span className="block truncate text-xs text-gray-500">{placeOf(p)}</span>
                      <span className="block text-xs text-gray-400">
                        {statusInfo(p.status).label} · {ago(p.created_at)}
                      </span>
                    </span>
                    <a
                      href={`https://www.google.com/maps?q=${p.latitude},${p.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`Open ${p.name} in Google Maps`}
                      title="Open in Google Maps"
                      className="mt-1 shrink-0 text-gray-400 hover:text-blue-600"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {data.points.length > LIST_LIMIT && (
            <p className="border-t px-4 py-2 text-xs text-gray-400">Showing the newest {LIST_LIMIT}. Narrow the filters to see others.</p>
          )}
        </aside>
      </div>

      <div className="pt-4">
        <CountryPerformance embedded />
      </div>
    </div>
  );
}
