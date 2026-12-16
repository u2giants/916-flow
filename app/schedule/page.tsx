import { and, asc, eq, gte, lte, or, ilike } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { buildLookups, fmtDate, todayNY } from "@/lib/queries/build";
import { Empty, NoneOpts, Opts, Tabs, SCHEDULE_TABS } from "@/components/build/ui";
import {
  addScheduleDependency, addScheduleTask, registerScheduleSource, updateScheduleTask,
} from "@/components/build/actions";

const TASK_STATUSES = ["Not Started", "In Progress", "Waiting", "Blocked", "Complete", "Cancelled"];

function days(a: string | null, b: string | null) {
  if (!a || !b) return null;
  return Math.round((new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / 86400000);
}

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const p = await requireProject();
  const sp = await searchParams;
  const db = await getDb();
  const pid = p.id;
  const q = (sp.q ?? "").trim();
  const status = sp.status ?? "";
  const today = todayNY();
  const horizon = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10);

  const conds = [eq(schema.scheduleTasks.projectId, pid)];
  if (status) conds.push(eq(schema.scheduleTasks.status, status));
  if (q) conds.push(or(ilike(schema.scheduleTasks.name, `%${q}%`), ilike(schema.scheduleTasks.taskCode, `%${q}%`),
    ilike(schema.scheduleTasks.responsibleParty, `%${q}%`), ilike(schema.scheduleTasks.notes, `%${q}%`))!);

  const [lk, tasks, allTasks, links, sources, procurement, decisions] = await Promise.all([
    buildLookups(pid),
    db.select().from(schema.scheduleTasks).where(and(...conds)).orderBy(asc(schema.scheduleTasks.taskCode), asc(schema.scheduleTasks.startDate)),
    db.select().from(schema.scheduleTasks).where(eq(schema.scheduleTasks.projectId, pid)),
    db.select().from(schema.scheduleLinks).where(eq(schema.scheduleLinks.projectId, pid)),
    db.select().from(schema.scheduleSources).where(eq(schema.scheduleSources.projectId, pid)).orderBy(asc(schema.scheduleSources.createdAt)),
    db.select().from(schema.procurementItems).where(and(eq(schema.procurementItems.projectId, pid), gte(schema.procurementItems.requiredOnSiteDate, today))),
    db.select().from(schema.scheduleTasks).where(and(eq(schema.scheduleTasks.projectId, pid), eq(schema.scheduleTasks.ownerDecisionRequired, true))),
  ]);
  const taskName = new Map(allTasks.map((t) => [t.id, t.name]));
  const lookAhead = allTasks.filter((t) => t.startDate && t.startDate >= today && t.startDate <= horizon);
  const late = allTasks.filter((t) => t.finishDate && t.finishDate < today && t.status !== "Complete" && t.status !== "Cancelled");
  const critical = allTasks.filter((t) => t.critical);

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">SCHEDULE CONTROL</p>
          <h1>Schedule</h1>
          <p className="muted">Owner-side schedule, dependencies, procurement exposure, look-ahead and contractor schedule reconciliation.</p>
        </div>
      </header>
      <Tabs active="/schedule" items={SCHEDULE_TABS} />

      <section className="panel">
        <div className="panel-title"><div><h2>Master schedule / Gantt register</h2>
          <p className="muted">Unscheduled activities stay visible. Sequence, dates, durations and criticality are not assumed.</p></div></div>
        <form method="get" className="form-grid">
          <label><span>Search</span><input name="q" defaultValue={q} placeholder="Search code, activity, party, notes" /></label>
          <label><span>Status</span>
            <select name="status" defaultValue={status}>
              <option value="">All statuses</option><Opts items={TASK_STATUSES} />
            </select>
          </label>
          <div><button className="small-button" type="submit">Apply</button> <a className="small-button" href="/schedule">Reset</a></div>
        </form>
        {tasks.length === 0 ? (
          <Empty>No schedule activities yet. Add one below or load the contractor schedule in <a href="/data">Data Bridge</a>.</Empty>
        ) : (
          <div className="table-wrap"><table>
            <thead><tr><th>Code</th><th>Activity</th><th>Status</th><th>Baseline</th><th>Current</th><th>Dur.</th><th>%</th><th>Float</th><th>Critical</th><th>Variance</th><th>Update</th></tr></thead>
            <tbody>{tasks.map((t) => {
              const variance = days(t.baselineFinishDate, t.finishDate);
              return (
                <tr key={t.id}>
                  <td>{t.taskCode ?? "—"}</td>
                  <td>{t.name}</td>
                  <td>{t.status ?? "—"}</td>
                  <td>{fmtDate(t.baselineStartDate)} → {fmtDate(t.baselineFinishDate)}</td>
                  <td>{fmtDate(t.startDate)} → {fmtDate(t.finishDate)}</td>
                  <td>{t.durationDays ?? "—"}</td>
                  <td>{t.percentComplete ?? "—"}</td>
                  <td>{t.totalFloatDays ?? "—"}</td>
                  <td>{t.critical ? "Yes" : "No"}</td>
                  <td>{variance === null ? "—" : `${variance > 0 ? "+" : ""}${variance} d`}</td>
                  <td>
                    <form action={updateScheduleTask} className="form-grid">
                      <input type="hidden" name="id" value={t.id} />
                      <select name="status" defaultValue={t.status ?? "Not Started"}><Opts items={TASK_STATUSES} /></select>
                      <input name="start_date" type="date" defaultValue={t.startDate ?? ""} />
                      <input name="finish_date" type="date" defaultValue={t.finishDate ?? ""} />
                      <input name="percent_complete" type="number" step="0.01" defaultValue={t.percentComplete ?? ""} placeholder="%" />
                      <input name="total_float_days" type="number" defaultValue={t.totalFloatDays ?? ""} placeholder="Float" />
                      <input name="owner_decision_deadline" type="date" defaultValue={t.ownerDecisionDeadline ?? ""} />
                      <label><input type="checkbox" name="critical" defaultChecked={t.critical ?? false} /> Critical</label>
                      <label><input type="checkbox" name="owner_decision_required" defaultChecked={t.ownerDecisionRequired ?? false} /> Owner decision</label>
                      <button className="small-button" type="submit">Save</button>
                    </form>
                  </td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>21-day look-ahead &amp; late-task alerts</h2></div></div>
        {lookAhead.length === 0 ? <p className="muted">No dated activities fall in the next 21 days.</p> : (
          <ul>{lookAhead.map((t) => <li key={t.id}>{fmtDate(t.startDate)} · {t.name} ({t.status ?? "—"})</li>)}</ul>
        )}
        {late.length > 0 ? <p><strong>{late.length} activit{late.length === 1 ? "y is" : "ies are"} past finish and not complete.</strong></p> : null}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Critical path control</h2></div></div>
        {critical.length === 0 ? <p className="muted">No activities are marked critical yet. Criticality should come from real schedule logic, not guesses.</p> : (
          <ul>{critical.map((t) => <li key={t.id}>{t.taskCode ?? ""} {t.name}</li>)}</ul>
        )}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Owner decisions due</h2></div></div>
        {decisions.length === 0 ? <p className="muted">No owner decisions tied to activities.</p> : (
          <ul>{decisions.map((t) => <li key={t.id}>{t.name}: {fmtDate(t.ownerDecisionDeadline)}</li>)}</ul>
        )}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Calendar view</h2></div></div>
        <p className="muted">{allTasks.filter((t) => t.startDate).length} activities carry a start date.</p>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Dependencies</h2></div></div>
        {links.length === 0 ? <p className="muted">No dependencies yet.</p> : (
          <ul>{links.map((l) => (
            <li key={l.id}>{taskName.get(l.predecessorId)} → {taskName.get(l.successorId)} ({l.linkType}, lag {l.lagDays ?? 0} d)</li>
          ))}</ul>
        )}
        <form action={addScheduleDependency} className="form-grid">
          <label><span>Predecessor</span>
            <select name="predecessor_task_id" required><NoneOpts items={allTasks.map((t) => ({ id: t.id, label: t.name }))} noneLabel="Select" /></select>
          </label>
          <label><span>Successor</span>
            <select name="successor_task_id" required><NoneOpts items={allTasks.map((t) => ({ id: t.id, label: t.name }))} noneLabel="Select" /></select>
          </label>
          <label><span>Type</span><select name="dependency_type"><Opts items={["FS", "SS", "FF", "SF"]} /></select></label>
          <label><span>Lag days</span><input name="lag_days" type="number" /></label>
          <div><button className="primary-button" type="submit">Add dependency</button></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Procurement schedule exposure</h2></div></div>
        {procurement.length === 0 ? <p className="muted">No upcoming procurement items with an on-site date.</p> : (
          <ul>{procurement.map((i) => <li key={i.id}>{i.itemName}: on site {fmtDate(i.requiredOnSiteDate)}</li>)}</ul>
        )}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Add / edit schedule activity</h2></div></div>
        <form action={addScheduleTask} className="form-grid">
          <label><span>Task code</span><input name="task_code" placeholder="SCH-001" /></label>
          <label><span>Activity name</span><input name="name" required /></label>
          <label><span>Type</span><select name="task_type"><Opts items={["Activity", "Milestone", "Summary", "Procurement", "Decision"]} /></select></label>
          <label><span>Status</span><select name="status"><Opts items={TASK_STATUSES} /></select></label>
          <label><span>Room</span><select name="room_id"><NoneOpts items={lk.rooms.map((r) => ({ id: r.id, label: r.name }))} noneLabel="—" /></select></label>
          <label><span>Responsible party</span><input name="responsible_party" placeholder="gc / owner / vendor" /></label>
          <label><span>Baseline start</span><input name="baseline_start_date" type="date" /></label>
          <label><span>Baseline finish</span><input name="baseline_finish_date" type="date" /></label>
          <label><span>Current start</span><input name="start_date" type="date" /></label>
          <label><span>Current finish</span><input name="finish_date" type="date" /></label>
          <label><span>Duration days</span><input name="duration_days" type="number" /></label>
          <label><span>Float days</span><input name="total_float_days" type="number" /></label>
          <label><span>% complete</span><input name="percent_complete" type="number" step="0.01" /></label>
          <label><span>Owner decision deadline</span><input name="owner_decision_deadline" type="date" /></label>
          <label><input type="checkbox" name="critical" /> Critical path</label>
          <label><input type="checkbox" name="owner_decision_required" /> Owner decision required</label>
          <label className="span-2"><span>Notes</span><textarea name="notes" /></label>
          <div><button className="primary-button" type="submit">Add activity</button></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Contractor schedule import / reconciliation register</h2>
          <p className="muted">Register the contractor schedule source, revision and reconciliation notes here.</p></div></div>
        {sources.length === 0 ? <p className="muted">No schedule sources registered.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Source</th><th>Date</th><th>Revision</th><th>Status</th></tr></thead>
            <tbody>{sources.map((s) => (
              <tr key={s.id}><td>{s.sourceName}</td><td>{fmtDate(s.scheduleDate)}</td><td>{s.revision ?? "—"}</td><td>{s.status}</td></tr>
            ))}</tbody>
          </table></div>
        )}
        <form action={registerScheduleSource} className="form-grid">
          <label><span>Source name</span><input name="source_name" required placeholder="GC Baseline Schedule" /></label>
          <label><span>Schedule date</span><input name="schedule_date" type="date" /></label>
          <label><span>Revision</span><input name="revision" /></label>
          <label className="span-2"><span>Notes</span><textarea name="notes" /></label>
          <div><button className="primary-button" type="submit">Register schedule source</button></div>
        </form>
      </section>
    </>
  );
}
