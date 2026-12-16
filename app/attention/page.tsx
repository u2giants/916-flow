import Link from "next/link";
import { requireProject } from "@/lib/project";
import { getOwnerSnapshot, filterAttention, type AttentionRow } from "@/lib/queries/overview";
import { dateText } from "@/components/overview/format";
import { saveFollowup } from "@/components/overview/actions";

const c = (n: string) => `attention-module__OSncVq__${n}`;
const CATEGORIES = ["Allowance", "Data Readiness", "Scope", "Schedule", "Procurement"];

export default async function AttentionPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const { d, alerts } = await getOwnerSnapshot(project.id);
  const names = new Map(d.users.map((u) => [u.id, `${u.fullName}${u.title ? " · " + u.title : ""}`]));
  const nameOf = (id: string | null) => (id ? names.get(id) ?? "Assigned" : "Unassigned");
  const state = sp.state ?? "Actionable";
  const rows: AttentionRow[] = filterAttention(alerts, { q: sp.q, severity: sp.severity, category: sp.category, state }, nameOf);
  const users = d.users.filter((u) => u.active);

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">OWNER ACTION QUEUE</p>
        <h1>Attention</h1>
        <p className="muted">
          One prioritized workbench for project risk, readiness and owner follow-through. Source records remain authoritative;
          this layer tracks who is responsible and what was decided.
        </p>
        <div className="actions">
          <Link className="small-button" href="/dashboard">Dashboard</Link>
          <Link className="small-button" href="/reports">Weekly Report</Link>
        </div>
      </header>

      <section className={c("panel")}>
        <h2>Attention queue</h2>
        <p className="muted">Critical first, then high, then medium. Snoozing never resolves the source condition.</p>
        <form method="get" className={c("filters")}>
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Search alert, note or assignee" />
          <select name="severity" defaultValue={sp.severity ?? "all"}>
            <option value="all">All severity</option>
            <option>Critical</option><option>High</option><option>Medium</option><option>Low</option>
          </select>
          <select name="category" defaultValue={sp.category ?? "all"}>
            <option value="all">All categories</option>
            {CATEGORIES.map((cat) => <option key={cat}>{cat}</option>)}
          </select>
          <select name="state" defaultValue={state}>
            {["Actionable", "All", "Unassigned", "Acknowledged", "Watching", "Snoozed"].map((s) => <option key={s}>{s}</option>)}
          </select>
          <button className="small-button" type="submit">Filter</button>
        </form>
      </section>

      {rows.length === 0 && (
        <div className="empty-card">
          No alerts match these filters. Import budget, GC estimate, schedule and procurement data in <Link href="/data">Data Bridge</Link> to create attention items.
        </div>
      )}

      <section className={c("alertList")}>
        {rows.map((a) => (
          <article key={a.key} className={c("alert")}>
            <div className={c("alertTop")}>
              <span className={`${c("badge")} ${c(a.severity.toLowerCase())}`}>{a.severity}</span>
              <span className={c("category")}>{a.category}</span>
              <span className={c("meta")}>{a.disposition}{a.snoozed ? ` · snoozed until ${dateText(a.snoozedUntil)}` : ""} · {nameOf(a.assignedTo)}</span>
            </div>
            <h3 className={c("alertTitle")}>{a.title}</h3>
            <p className="muted">{a.detail}</p>
            {a.dueDate && <p className="muted">Due {dateText(a.dueDate)}</p>}
            {a.ownerNote && <p className={c("noteField")}>{a.ownerNote}</p>}
            <div className={c("actions")}>
              <Link className="small-button" href={a.href}>Open source</Link>
            </div>
            <details className={c("manage")}>
              <summary>Manage follow-up</summary>
              <form action={saveFollowup} className={c("manageForm")}>
                <input type="hidden" name="alertKey" value={a.key} />
                <label><span>Status</span>
                  <select name="disposition" defaultValue={a.disposition}>
                    <option>Open</option><option>Acknowledged</option><option>Watching</option>
                  </select>
                </label>
                <label><span>Assigned to</span>
                  <select name="assignedTo" defaultValue={a.assignedTo ?? ""}>
                    <option value="">Unassigned</option>
                    {users.map((u) => <option key={u.id} value={u.id}>{u.fullName}{u.title ? ` · ${u.title}` : ""}</option>)}
                  </select>
                </label>
                <label><span>Snooze until</span>
                  <input type="date" name="snoozedUntil" defaultValue={a.snoozedUntil ?? ""} />
                </label>
                <label><span>Owner note</span>
                  <textarea name="ownerNote" defaultValue={a.ownerNote ?? ""} placeholder="What are we waiting for, who owns it, or what was decided?" />
                </label>
                <button className="primary-button" type="submit">Save follow-up</button>
              </form>
            </details>
          </article>
        ))}
      </section>
    </>
  );
}
