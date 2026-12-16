import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { fmtDate, todayNY } from "@/lib/queries/build";
import { Empty, Opts, Pill, SCHEDULE_TABS, Tabs } from "@/components/build/ui";

const STATES = ["Owner overdue", "Task undated", "Procurement link needed", "Delivery risk", "Ready"];

const addDays = (d: string, n: number) => {
  const t = new Date(`${d}T12:00:00`);
  t.setDate(t.getDate() + n);
  return t.toISOString().slice(0, 10);
};

export default async function ReadinessPage({ searchParams }: { searchParams: Promise<{ state?: string; q?: string }> }) {
  const p = await requireProject();
  const sp = await searchParams;
  const db = await getDb();
  const pid = p.id;
  const today = todayNY();
  const q = (sp.q ?? "").trim().toLowerCase();
  const [items, tasks, links, decisions] = await Promise.all([
    db.select().from(schema.procurementItems).where(eq(schema.procurementItems.projectId, pid)).orderBy(asc(schema.procurementItems.requiredOnSiteDate)),
    db.select().from(schema.scheduleTasks).where(eq(schema.scheduleTasks.projectId, pid)),
    db.select().from(schema.procurementTaskLinks).where(eq(schema.procurementTaskLinks.projectId, pid)),
    db.select().from(schema.scheduleTasks).where(eq(schema.scheduleTasks.projectId, pid)),
  ]);
  const taskById = new Map(tasks.map((t) => [t.id, t]));

  const rows = items.map((item) => {
    const mine = links.filter((l) => l.procurementItemId === item.id);
    const candidates: string[] = [];
    for (const l of mine) {
      const t = taskById.get(l.scheduleTaskId);
      if (t?.startDate) candidates.push(addDays(t.startDate, -(l.bufferDays ?? 0)));
    }
    if (item.requiredOnSiteDate && item.leadTimeDays) candidates.push(addDays(item.requiredOnSiteDate, -item.leadTimeDays));
    const actionDate = candidates.length ? candidates.sort()[0] : null;
    const states: string[] = [];
    if (actionDate && actionDate < today && item.status !== "Delivered" && item.status !== "Installed") states.push("Owner overdue");
    if (mine.length === 0) states.push("Procurement link needed");
    if (mine.length > 0 && mine.every((l) => !taskById.get(l.scheduleTaskId)?.startDate)) states.push("Task undated");
    if (item.requiredOnSiteDate && item.expectedDeliveryDate && item.expectedDeliveryDate > item.requiredOnSiteDate) states.push("Delivery risk");
    if (states.length === 0) states.push("Ready");
    return { item, actionDate, states, activities: mine.map((l) => taskById.get(l.scheduleTaskId)?.name ?? "—") };
  });

  const visible = rows.filter((r) => (!sp.state || r.states.includes(sp.state))
    && (!q || r.item.itemName.toLowerCase().includes(q)));
  const decisionTasks = decisions.filter((t) => t.ownerDecisionRequired || t.ownerDecisionDeadline);

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">SCHEDULE READINESS &amp; OWNER DEADLINES</p>
          <h1>Know what must be decided or ordered before it delays the build.</h1>
          <p className="muted">Each procurement item is connected to the construction activity it protects. Dates come only from confirmed schedule data; an undated activity stays undated.</p>
        </div>
      </header>
      <Tabs active="/schedule/readiness" items={SCHEDULE_TABS} />

      <section className="panel">
        <div className="panel-title"><div><h2>Choice → construction activity → owner action date</h2>
          <p className="muted">The earliest action date is the earliest of: confirmed activity start minus its buffer, or required-on-site minus lead time.</p></div></div>
        <form method="get" className="form-grid">
          <label><span>State</span>
            <select name="state" defaultValue={sp.state ?? ""}><option value="">All states</option><Opts items={STATES} /></select>
          </label>
          <label><span>Search</span><input name="q" defaultValue={sp.q ?? ""} placeholder="Item name" /></label>
          <div><button className="small-button" type="submit">Filter</button> <a className="small-button" href="/schedule/readiness">Reset</a></div>
        </form>
        {visible.length === 0 ? <Empty>No procurement items match. Add items on the Procurement page.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Item</th><th>Protects activity</th><th>Required on site</th><th>Owner action by</th><th>State</th></tr></thead>
            <tbody>{visible.map((r) => (
              <tr key={r.item.id}>
                <td>{r.item.itemName}</td>
                <td>{r.activities.join(", ") || "—"}</td>
                <td>{fmtDate(r.item.requiredOnSiteDate)}</td>
                <td>{r.actionDate ? fmtDate(r.actionDate) : "Not set"}</td>
                <td>{r.states.map((s) => <Pill key={s} tone={s === "Owner overdue" || s === "Delivery risk" ? "danger" : undefined}>{s}</Pill>)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Owner decision deadlines</h2></div></div>
        {decisionTasks.length === 0 ? <p className="muted">No owner decisions are tied to activities.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Activity</th><th>Decision required</th><th>Deadline</th></tr></thead>
            <tbody>{decisionTasks.map((t) => (
              <tr key={t.id}>
                <td>{t.name}</td>
                <td>{t.ownerDecisionRequired ? "Yes" : "No"}</td>
                <td>{t.ownerDecisionDeadline ? `${fmtDate(t.ownerDecisionDeadline)}${t.ownerDecisionDeadline < today ? " (overdue)" : ""}` : "Not set"}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
