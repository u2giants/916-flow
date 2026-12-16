import Link from "next/link";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { fmtDate, todayNY } from "@/lib/queries/build";
import { Empty, Opts, Pill } from "@/components/build/ui";
import { createDailyLog, updateDailyLog } from "@/components/build/actions";

const addDays = (d: string, n: number) => {
  const t = new Date(`${d}T12:00:00`);
  t.setDate(t.getDate() + n);
  return t.toISOString().slice(0, 10);
};

export default async function FieldControlPage() {
  const p = await requireProject();
  const db = await getDb();
  const pid = p.id;
  const today = todayNY();
  const weekEnd = addDays(today, 7);
  const [todayLog, logs, observations, punch, tasks, inspections, deliveries, rfis, decisions, notes] = await Promise.all([
    db.select().from(schema.dailyLogs).where(and(eq(schema.dailyLogs.projectId, pid), eq(schema.dailyLogs.logDate, today))).limit(1),
    db.select().from(schema.dailyLogs).where(eq(schema.dailyLogs.projectId, pid)).orderBy(desc(schema.dailyLogs.logDate)).limit(7),
    db.select().from(schema.observations).where(eq(schema.observations.projectId, pid)),
    db.select().from(schema.punchItems).where(eq(schema.punchItems.projectId, pid)),
    db.select().from(schema.scheduleTasks).where(and(eq(schema.scheduleTasks.projectId, pid), lte(schema.scheduleTasks.startDate, weekEnd), gte(schema.scheduleTasks.finishDate, today))),
    db.select().from(schema.inspections).where(and(eq(schema.inspections.projectId, pid), gte(schema.inspections.scheduledDate, today), lte(schema.inspections.scheduledDate, weekEnd))),
    db.select().from(schema.procurementItems).where(and(eq(schema.procurementItems.projectId, pid), gte(schema.procurementItems.expectedDeliveryDate, today), lte(schema.procurementItems.expectedDeliveryDate, weekEnd))),
    db.select().from(schema.rfis).where(eq(schema.rfis.projectId, pid)),
    db.select().from(schema.projectDecisions).where(eq(schema.projectDecisions.projectId, pid)),
    db.select().from(schema.fieldNotes).where(eq(schema.fieldNotes.projectId, pid)),
  ]);
  const log = todayLog[0];
  const openObs = observations.filter((o) => o.status === "Open" || o.status === "Monitoring");
  const openPunch = punch.filter((i) => i.status !== "Closed");
  const pastDue = [
    ...rfis.filter((r) => r.dueDate && r.dueDate < today && !r.closedAt && r.status !== "Closed" && r.status !== "Cancelled")
      .map((r) => ({ key: `rfi-${r.id}`, label: `${r.rfiNo} · ${r.title}`, due: r.dueDate })),
    ...decisions.filter((d) => d.dueDate && d.dueDate < today && d.status === "Open")
      .map((d) => ({ key: `dec-${d.id}`, label: `${d.decisionNo} · ${d.title}`, due: d.dueDate })),
  ];
  const recentNotes = (date: string) => notes.filter((n) => n.noteDate === date);

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">FIELD · TODAY</p>
          <h1>Today, carry-forward &amp; 7-day lookahead</h1>
          <p className="muted">A daily control desk for what happened, what is unresolved, what is coming next and which field observations are still open.</p>
        </div>
        <Link className="small-button" href="/field">Daily logs</Link>
      </header>

      <section className="panel">
        <div className="panel-title"><div><h2>Today’s field record</h2><p className="muted">{fmtDate(today)} · one defensible record per project day.</p></div>
          {log ? <Pill>{log.status}</Pill> : null}</div>
        {log ? (
          <form action={updateDailyLog} className="form-grid">
            <input type="hidden" name="id" value={log.id} />
            <label><span>Weather</span><input name="weather_condition" defaultValue={log.weatherCondition ?? ""} /></label>
            <label><span>Site conditions</span><input name="site_conditions" defaultValue={log.siteConditions ?? ""} /></label>
            <label><span>Work summary</span><input name="work_summary" defaultValue={log.workSummary ?? ""} /></label>
            <label><span>Workers</span><input name="workers" type="number" defaultValue={log.workers ?? 0} /></label>
            <label><span>Labor hours</span><input name="labor_hours" defaultValue={log.laborHours ?? "0"} /></label>
            <label><span>Status</span><select name="status" defaultValue={log.status}><Opts items={["Draft", "Submitted", "Locked"]} /></select></label>
            <div><button className="primary-button" type="submit">Save today’s record</button></div>
          </form>
        ) : (
          <form action={createDailyLog} className="form-grid">
            <input type="hidden" name="log_date" value={today} />
            <label><span>Weather</span><input name="weather_condition" placeholder="Clear, rain, snow" /></label>
            <label><span>Site conditions</span><input name="site_conditions" placeholder="Dry, muddy, access restrictions" /></label>
            <label><span>Initial work summary</span><input name="work_summary" placeholder="What is planned / underway today?" /></label>
            <label><input type="checkbox" name="no_work_day" /> No work occurred today</label>
            <label><span>No-work reason</span><input name="no_work_reason" placeholder="Required only when no work is checked" /></label>
            <div><button className="primary-button" type="submit">Start today’s field record</button></div>
          </form>
        )}
        {log?.status === "Locked" ? <p className="muted">This record is locked and cannot change.</p> : null}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>7-day owner’s-rep lookahead</h2>
          <p className="muted">Schedule work, inspections, expected deliveries and decisions from {fmtDate(today)} through {fmtDate(weekEnd)}.</p></div></div>
        {tasks.length + inspections.length + deliveries.length === 0 ? <Empty>Nothing is scheduled in the next seven days.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Date / window</th><th>Type</th><th>Item</th><th>Status</th></tr></thead>
            <tbody>
              {tasks.map((t) => <tr key={`t-${t.id}`}><td>{fmtDate(t.startDate)} → {fmtDate(t.finishDate)}</td><td>Activity</td><td>{t.name}</td><td>{t.status ?? "—"}</td></tr>)}
              {inspections.map((i) => <tr key={`i-${i.id}`}><td>{fmtDate(i.scheduledDate)}</td><td>Inspection</td><td>{i.title}</td><td>{i.status}</td></tr>)}
              {deliveries.map((d) => <tr key={`d-${d.id}`}><td>{fmtDate(d.expectedDeliveryDate)}</td><td>Delivery</td><td>{d.itemName}</td><td>{d.status ?? "—"}</td></tr>)}
            </tbody>
          </table></div>
        )}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Carry-forward action queue</h2>
          <p className="muted">Unresolved observations and punch items stay visible across days until actually closed.</p></div></div>
        {openObs.length + openPunch.length === 0 ? <p className="muted">Nothing carried forward.</p> : (
          <ul>
            {openObs.map((o) => <li key={`o-${o.id}`}>Observation {o.observationNo ?? ""} · {o.title} ({o.status})</li>)}
            {openPunch.map((i) => <li key={`p-${i.id}`}>Punch P-{String(i.punchNo ?? 0).padStart(3, "0")} · {i.title} ({i.status})</li>)}
          </ul>
        )}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Past-due coordination</h2>
          <p className="muted">Dated RFIs and decisions that are already behind today.</p></div></div>
        {pastDue.length === 0 ? <p className="muted">Nothing past due.</p> : (
          <ul>{pastDue.map((x) => <li key={x.key}>{x.label} · due {fmtDate(x.due)}</li>)}</ul>
        )}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Recent daily-record quality</h2>
          <p className="muted">Whether the field record is becoming defensible day by day.</p></div></div>
        {logs.length === 0 ? <p className="muted">No daily records yet.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Date</th><th>Status</th><th>Workers</th><th>Field notes</th><th>Open obs.</th></tr></thead>
            <tbody>{logs.map((l) => (
              <tr key={l.id}>
                <td>{fmtDate(l.logDate)}</td><td>{l.status}</td><td>{l.workers ?? 0}</td>
                <td>{recentNotes(l.logDate).length}</td><td>{openObs.length}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
