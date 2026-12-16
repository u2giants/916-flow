import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { getOwnerSnapshot } from "@/lib/queries/overview";
import { dateText, estText, money } from "@/components/overview/format";
import { refreshCollaboration } from "@/components/overview/actions";

const c = (n: string) => `collaboration-module__a1dr6q__${n}`;

export default async function CollaborationPage() {
  const project = await requireProject();
  const { alerts, counts, d } = await getOwnerSnapshot(project.id);
  const db = await getDb();
  const activity = await db.select().from(schema.auditLog)
    .where(eq(schema.auditLog.projectId, project.id))
    .orderBy(desc(schema.auditLog.createdAt))
    .limit(50);
  const names = new Map(d.users.map((u) => [u.id, u.fullName]));
  const open = alerts.filter((a) => !a.snoozed && a.disposition !== "Acknowledged");

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">ACCOUNTABILITY &amp; COLLABORATION</p>
        <h1>Project inbox, assignments &amp; audit trail</h1>
        <p className="muted">One place to see what changed, who changed it, what is due, and which project records need a response.</p>
        <div className="actions">
          <Link className="small-button" href="/reports">Owner Reports</Link>
          <Link className="small-button" href="/data">Data Bridge</Link>
        </div>
      </header>

      <section className={c("panel")}>
        <div className={c("header")}>
          <div>
            <h2>Notification center</h2>
            <p className="muted">Current due dates and project risks are regenerated from live records.</p>
          </div>
          <form action={refreshCollaboration}>
            <button className="small-button" type="submit">Refresh</button>
          </form>
        </div>
        <div className={c("body")}>
          <p><strong>{counts.total}</strong> attention items · <strong>{counts.unassigned}</strong> unassigned · <strong>{open.length}</strong> awaiting a response</p>
          {open.length === 0 && <div className={c("empty")}>Nothing is waiting on an owner response.</div>}
          {open.slice(0, 25).map((a) => (
            <Link key={a.key} className={c("activity")} href="/attention">
              <div className={c("activityTop")}>
                <span className={c("activityTags")}>{a.severity} · {a.category}</span>
                <span className="muted">{a.assignedTo ? names.get(a.assignedTo) ?? "Assigned" : "Unassigned"}</span>
              </div>
              <strong>{a.title}</strong>
              <p className="muted">{a.detail}{a.dueDate ? ` · due ${dateText(a.dueDate)}` : ""}{a.amount != null ? ` · ${money(a.amount)}` : ""}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className={c("panel")}>
        <h2>Change history</h2>
        <p className="muted">Database-backed activity captures the actor, operation and changed fields. Financial events remain restricted by financial access.</p>
        {activity.length === 0 && <div className={c("empty")}>No activity yet.</div>}
        {activity.map((r) => (
          <article key={r.id} className={c("activity")}>
            <div className={c("activityTop")}>
              <span className={c("activityTags")}>{r.action}</span>
              <span className="muted">{r.actor ?? "System"} · {estText(r.createdAt)}</span>
            </div>
            <strong>{r.entity ?? "Record"}</strong>
            <p className="muted">{r.entityId ?? ""}</p>
          </article>
        ))}
        <Link className="small-button" href="/audit">Full audit trail</Link>
      </section>
    </>
  );
}
