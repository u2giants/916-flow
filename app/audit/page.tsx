import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { estText } from "@/components/overview/format";

const c = (n: string) => `audit-module__-RVI6G__${n}`;
const FINANCIAL = /budget|payment|invoice|estimate|change|cost|money|allowance/i;

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const db = await getDb();
  const rows = await db.select().from(schema.auditLog)
    .where(eq(schema.auditLog.projectId, project.id))
    .orderBy(desc(schema.auditLog.createdAt))
    .limit(5000);

  const q = (sp.q ?? "").trim().toLowerCase();
  const type = sp.type && sp.type !== "all" ? sp.type : null;
  const action = sp.action && sp.action !== "all" ? sp.action : null;
  const flag = sp.flag && sp.flag !== "all" ? sp.flag : null;
  const from = sp.from ? new Date(sp.from + "T00:00:00Z") : null;
  const to = sp.to ? new Date(sp.to + "T23:59:59Z") : null;

  const filtered = rows.filter((r) => {
    if (type && r.entity !== type) return false;
    if (action && r.action !== action) return false;
    const financial = FINANCIAL.test(r.entity ?? "");
    if (flag === "Financial" && !financial) return false;
    if (flag === "Standard" && financial) return false;
    if (flag === "Approval" && !/approv/i.test(`${r.entity} ${r.action}`)) return false;
    if (from && r.createdAt < from) return false;
    if (to && r.createdAt > to) return false;
    if (q) {
      const hay = `${r.entity} ${r.entityId} ${r.action} ${r.actor} ${JSON.stringify(r.detail ?? {})}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }).slice(0, 500);

  const types = [...new Set(rows.map((r) => r.entity).filter(Boolean))] as string[];

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">AUDIT TRAIL &amp; ACCOUNTABILITY</p>
        <h1>Project audit trail</h1>
        <p className="muted">Immutable, searchable history of important project changes. Financial audit records remain visible only to members with financial access.</p>
        <div className="actions">
          <Link className="small-button" href="/collaboration">Collaboration</Link>
          <Link className="small-button" href="/audit/export">Export CSV</Link>
        </div>
      </header>

      <section className={c("panel")}>
        <form method="get" className="filters">
          <label><span>Search</span><input name="q" defaultValue={sp.q ?? ""} placeholder="Record, field, action or ID" /></label>
          <label><span>Record type</span>
            <select name="type" defaultValue={sp.type ?? "all"}>
              <option value="all">All types</option>
              {types.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label><span>Action</span>
            <select name="action" defaultValue={sp.action ?? "all"}>
              <option value="all">All actions</option><option>Created</option><option>Updated</option><option>Deleted</option>
            </select>
          </label>
          <label><span>Audit class</span>
            <select name="flag" defaultValue={sp.flag ?? "all"}>
              <option value="all">All classes</option><option>Standard</option><option>Financial</option><option>Approval</option>
            </select>
          </label>
          <label><span>From</span><input type="date" name="from" defaultValue={sp.from ?? ""} /></label>
          <label><span>To</span><input type="date" name="to" defaultValue={sp.to ?? ""} /></label>
          <button className="primary-button" type="submit">Apply filters</button>
          <Link className="small-button" href="/audit">Reset</Link>
        </form>
      </section>

      <section className={c("panel")}>
        <h2>Change history</h2>
        <p className="muted">Showing the newest {filtered.length} matching records. Narrow the filters for older history.</p>
        {filtered.length === 0 && (
          <div className="empty-card">No audit records yet. Changes made in the app (imports, budget, attention and settings edits) appear here.</div>
        )}
        {filtered.map((r) => (
          <article key={r.id} className={c("event")}>
            <div className={c("eventTop")}>
              <span className={`${c("action")} ${c(String(r.action).toLowerCase())}`}>{r.action}</span>
              <span className={c("actor")}>{r.actor ?? "System"}</span>
              <span className="muted">{estText(r.createdAt)}</span>
            </div>
            <p className={c("titleLine")}>{r.entity ?? "Record"} · {r.entityId ?? "—"}</p>
            {r.detail != null && (
              <details className={c("details")}>
                <summary>Inspect before / after values</summary>
                <pre>{JSON.stringify(r.detail, null, 2)}</pre>
              </details>
            )}
          </article>
        ))}
      </section>
    </>
  );
}
