"use client";
import Link from "next/link";
import { useMemo, useState } from "react";

export type SearchItem = { id: string; label: string; sub: string; href: string };

/** Instant search over the project records already loaded to the page (no network calls). */
export function MobileSearch({ items, placeholder }: { items: SearchItem[]; placeholder: string }) {
  const [q, setQ] = useState("");
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 2) return [];
    return items.filter((i) => `${i.label} ${i.sub}`.toLowerCase().includes(t)).slice(0, 30);
  }, [q, items]);
  return (
    <div>
      <label className="mobile-search-label">
        <span>Search project</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} />
      </label>
      {q.trim().length > 0 && q.trim().length < 2 && <p className="mobile-search-hint">Type at least 2 characters.</p>}
      {results.map((r) => (
        <Link key={r.id} className="mobile-room-row" href={r.href}>
          <strong>{r.label}</strong> <span className="muted">{r.sub}</span>
        </Link>
      ))}
    </div>
  );
}
