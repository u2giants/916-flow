"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import s from "./AddressPicker.module.css";

/**
 * US address search-as-you-type (OpenStreetMap data via Photon) with a map.
 * Fills the form's address, city, state and zip, plus hidden lat/lng.
 */

type Place = { label: string; line: string; city: string; state: string; zip: string; lat: number; lng: number };

const STATES: Record<string, string> = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT",
  Delaware: "DE", "District of Columbia": "DC", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL",
  Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD",
  Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS", Missouri: "MO", Montana: "MT",
  Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY",
  "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA",
  "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT",
  Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY",
  "Puerto Rico": "PR",
};

type Feature = { geometry: { coordinates: [number, number] }; properties: Record<string, string | undefined> };

function toPlace(f: Feature): Place | null {
  const p = f.properties;
  if (p.countrycode !== "US") return null;
  const street = [p.housenumber, p.street ?? (p.housenumber ? undefined : p.name)].filter(Boolean).join(" ");
  const line = street || p.name || "";
  const city = p.city ?? p.town ?? p.village ?? p.locality ?? p.county ?? "";
  const state = STATES[p.state ?? ""] ?? p.state ?? "";
  if (!line) return null;
  const label = [line, city, [state, p.postcode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return { label, line, city, state, zip: p.postcode ?? "", lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] };
}

function setField(form: HTMLFormElement | null, name: string, value: string) {
  const el = form?.elements.namedItem(name);
  if (el instanceof HTMLInputElement) el.value = value;
}

export function AddressPicker({ inputClassName }: { inputClassName: string }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<Place | null>(null);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<{ map: import("leaflet").Map; marker: import("leaflet").Marker | null; L: typeof import("leaflet") } | null>(null);
  const skipSearch = useRef(false);

  // Search as you type (debounced), US only.
  useEffect(() => {
    if (skipSearch.current) { skipSearch.current = false; return; }
    const q = query.trim();
    if (q.length < 3) { setResults([]); return; }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=10&lang=en&bbox=-179.9,18.5,-66.5,71.5`;
        const res = await fetch(url, { signal: ctrl.signal });
        const data = (await res.json()) as { features: Feature[] };
        const seen = new Set<string>();
        const places = data.features.map(toPlace).filter((p): p is Place => !!p && !seen.has(p.label) && !!seen.add(p.label)).slice(0, 6);
        setResults(places); setActive(0); setOpen(true);
      } catch { /* aborted or offline: keep typing works */ }
      finally { setLoading(false); }
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [query]);

  // Map: a US overview until an address is picked.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !mapEl.current || mapRef.current) return;
      const map = L.map(mapEl.current, { scrollWheelZoom: false, zoomControl: true }).setView([39.5, -98.35], 3);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, attribution: "&copy; OpenStreetMap contributors",
      }).addTo(map);
      mapRef.current = { map, marker: null, L };
    })();
    return () => { cancelled = true; mapRef.current?.map.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => {
    const m = mapRef.current;
    if (!m || !picked) return;
    const icon = m.L.divIcon({ className: s.pin, html: "<span></span>", iconSize: [28, 28], iconAnchor: [14, 28] });
    m.marker?.remove();
    m.marker = m.L.marker([picked.lat, picked.lng], { icon }).addTo(m.map);
    m.map.flyTo([picked.lat, picked.lng], 17, { duration: 0.8 });
  }, [picked]);

  function choose(p: Place) {
    skipSearch.current = true;
    setQuery(p.line); setPicked(p); setOpen(false); setResults([]);
    const form = inputRef.current?.form ?? null;
    setField(form, "city", p.city); setField(form, "state", p.state); setField(form, "zip", p.zip);
    setField(form, "lat", String(p.lat)); setField(form, "lng", String(p.lng));
  }

  function onKey(e: React.KeyboardEvent) {
    if (!open || results.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % results.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a - 1 + results.length) % results.length); }
    else if (e.key === "Enter") { e.preventDefault(); choose(results[active]); }
    else if (e.key === "Escape") setOpen(false);
  }

  return (
    <div className={s.wrap}>
      <div className={s.search}>
        <svg className={s.searchIcon} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input
          ref={inputRef} id="address" name="address" autoComplete="off" role="combobox"
          aria-expanded={open} aria-controls="address-results" aria-autocomplete="list"
          placeholder="Start typing a US street address…" className={`${inputClassName} ${s.input}`}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setPicked(null); setField(inputRef.current?.form ?? null, "lat", ""); setField(inputRef.current?.form ?? null, "lng", ""); }}
          onFocus={() => results.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKey}
        />
        {loading && <span className={s.spinner} aria-hidden="true" />}
        {open && results.length > 0 && (
          <ul id="address-results" role="listbox" className={s.list}>
            {results.map((p, i) => (
              <li key={p.label} role="option" aria-selected={i === active}
                className={i === active ? `${s.option} ${s.optionActive}` : s.option}
                onMouseDown={(e) => { e.preventDefault(); choose(p); }} onMouseEnter={() => setActive(i)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
                <span><b>{p.line}</b><small>{[p.city, [p.state, p.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ")}</small></span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <input type="hidden" name="lat" /><input type="hidden" name="lng" />
      <div className={s.mapBox}>
        <div ref={mapEl} className={s.map} />
        {!picked && <div className={s.mapHint}>Pick an address to see it on the map</div>}
      </div>
    </div>
  );
}
