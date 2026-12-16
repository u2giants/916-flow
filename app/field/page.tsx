import Link from "next/link";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { buildLookups, fmtDate, FLOORS } from "@/lib/queries/build";
import { Empty, NoneOpts, Opts, Pill } from "@/components/build/ui";
import {
  addFieldNote, addInspection, addObservation, addPunchItem, createDailyLog, updatePunchItem,
  updateInspection, updateObservation, updateDailyLog,
} from "@/components/build/actions";

const LOG_STATUSES = ["Draft", "Submitted", "Locked"];
const OBS_STATUSES = ["Open", "Monitoring", "Resolved", "Closed", "Void"];
const PUNCH_STATUSES = ["Open", "In Progress", "Ready for Verification", "Closed"];

export default async function FieldPage({ searchParams }: { searchParams: Promise<{ log_q?: string; log_status?: string }> }) {
  const p = await requireProject();
  const sp = await searchParams;
  const db = await getDb();
  const pid = p.id;
  const logQ = (sp.log_q ?? "").trim();
  const logCond = [eq(schema.dailyLogs.projectId, pid)];
  if (sp.log_status) logCond.push(eq(schema.dailyLogs.status, sp.log_status));
  if (logQ) logCond.push(or(ilike(schema.dailyLogs.weatherCondition, `%${logQ}%`), ilike(schema.dailyLogs.siteConditions, `%${logQ}%`),
    ilike(schema.dailyLogs.workSummary, `%${logQ}%`))!);

  const [lk, logs, notes, observations, inspectionRows, punch, photos] = await Promise.all([
    buildLookups(pid),
    db.select().from(schema.dailyLogs).where(and(...logCond)).orderBy(desc(schema.dailyLogs.logDate)),
    db.select().from(schema.fieldNotes).where(eq(schema.fieldNotes.projectId, pid)).orderBy(desc(schema.fieldNotes.createdAt)),
    db.select().from(schema.observations).where(eq(schema.observations.projectId, pid)).orderBy(desc(schema.observations.createdAt)),
    db.select().from(schema.inspections).where(eq(schema.inspections.projectId, pid)).orderBy(desc(schema.inspections.createdAt)),
    db.select().from(schema.punchItems).where(eq(schema.punchItems.projectId, pid)).orderBy(desc(schema.punchItems.punchNo)),
    db.select().from(schema.sitePhotos).where(eq(schema.sitePhotos.projectId, pid)),
  ]);
  const roomName = new Map(lk.rooms.map((r) => [r.id, r.name]));
  const vendorName = new Map(lk.vendors.map((v) => [v.id, v.name]));
  const openObs = observations.filter((o) => o.status === "Open" || o.status === "Monitoring");
  const roomOpts = lk.rooms.map((r) => ({ id: r.id, label: r.name }));
  const vendorOpts = lk.vendors.map((v) => ({ id: v.id, label: v.name }));
  const taskOpts = lk.tasks.map((t) => ({ id: t.id, label: t.name }));

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">FIELD OPERATIONS</p>
          <h1>Daily site record &amp; punch control</h1>
          <p className="muted">Record who was on site, what actually happened, what arrived, what failed inspection and what still needs correction, tied back to rooms, trades and schedule.</p>
        </div>
      </header>
      <nav className="workspace-tabs" aria-label="Field views">
        <Link className="workspace-tab" href="/field/control">Today</Link>
        <Link className="workspace-tab active" aria-current="page" href="/field">Daily Logs &amp; Quality</Link>
        <Link className="workspace-tab" href="/field/observations">Observations</Link>
        <Link className="workspace-tab" href="/field/photos">Photos</Link>
        <Link className="workspace-tab" href="/mobile">Mobile</Link>
      </nav>

      <section className="panel">
        <div className="panel-title"><div><h2>Daily log register</h2>
          <p className="muted">One field record per project day. Locked records are immutable.</p></div></div>
        <form method="get" className="form-grid">
          <label><span>Search</span><input name="log_q" defaultValue={logQ} placeholder="Date, weather, status, site conditions" /></label>
          <label><span>Status</span>
            <select name="log_status" defaultValue={sp.log_status ?? ""}><option value="">All statuses</option><Opts items={LOG_STATUSES} /></select>
          </label>
          <div><button className="small-button" type="submit">Filter logs</button></div>
        </form>
        {logs.length === 0 ? <Empty>No daily records yet. Create today’s record below, or start it from the Today page.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Date</th><th>Status</th><th>Weather</th><th>Workers</th><th>Labor hrs</th><th>Activities</th><th>Deliveries</th><th>Photos</th></tr></thead>
            <tbody>{logs.map((l) => {
              const dayNotes = notes.filter((n) => n.noteDate === l.logDate);
              const photoCount = photos.filter((ph) => ph.takenAt && new Date(ph.takenAt).toISOString().slice(0, 10) === l.logDate).length;
              return (
                <tr key={l.id}>
                  <td>{fmtDate(l.logDate)}</td>
                  <td>{l.status}</td>
                  <td>{l.noWorkDay ? `No work: ${l.noWorkReason ?? ""}` : l.weatherCondition ?? "—"}</td>
                  <td>{l.workers ?? 0}</td>
                  <td>{l.laborHours ?? 0}</td>
                  <td>{dayNotes.filter((n) => n.noteType !== "Delivery").length}</td>
                  <td>{dayNotes.filter((n) => n.noteType === "Delivery").length}</td>
                  <td>{photoCount}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
        {logs.filter((l) => l.status !== "Locked").slice(0, 10).map((l) => (
          <form key={l.id} action={updateDailyLog} className="form-grid">
            <input type="hidden" name="id" value={l.id} />
            <strong className="span-2">{fmtDate(l.logDate)}</strong>
            <label><span>Status</span><select name="status" defaultValue={l.status}><Opts items={LOG_STATUSES} /></select></label>
            <label><span>Workers</span><input name="workers" type="number" defaultValue={l.workers ?? 0} /></label>
            <label><span>Labor hours</span><input name="labor_hours" defaultValue={l.laborHours ?? "0"} /></label>
            <label><span>Work summary</span><input name="work_summary" defaultValue={l.workSummary ?? ""} /></label>
            <label><span>Weather</span><input name="weather_condition" defaultValue={l.weatherCondition ?? ""} /></label>
            <label><span>Site conditions</span><input name="site_conditions" defaultValue={l.siteConditions ?? ""} /></label>
            <button className="small-button" type="submit">Save record</button>
          </form>
        ))}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Create daily log</h2>
          <p className="muted">Start with weather and general conditions; add trades, work and deliveries inside the log.</p></div></div>
        <form action={createDailyLog} className="form-grid">
          <label><span>Log date</span><input name="log_date" type="date" required /></label>
          <label><span>Weather</span><input name="weather_condition" placeholder="Clear / rain / snow" /></label>
          <label><span>Low °F</span><input name="temperature_low_f" /></label>
          <label><span>High °F</span><input name="temperature_high_f" /></label>
          <label><span>Precipitation in.</span><input name="precipitation_in" /></label>
          <label><span>Wind mph</span><input name="wind_mph" /></label>
          <label><span>Site conditions</span><input name="site_conditions" placeholder="Dry, muddy, protected, access constraints" /></label>
          <label><span>Initial work summary</span><input name="work_summary" placeholder="What is planned / underway today?" /></label>
          <label><input type="checkbox" name="no_work_day" /> No work occurred</label>
          <label><span>No-work reason</span><input name="no_work_reason" /></label>
          <div><button className="primary-button" type="submit">Create daily log</button></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Field notes</h2>
          <p className="muted">Fast site memory captured online.</p></div></div>
        {notes.length === 0 ? <p className="muted">No field notes yet.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Date</th><th>Type</th><th>Area</th><th>Title</th><th>Note</th></tr></thead>
            <tbody>{notes.slice(0, 50).map((n) => (
              <tr key={n.id}><td>{fmtDate(n.noteDate)}</td><td>{n.noteType}</td>
                <td>{[n.floor, n.roomId ? roomName.get(n.roomId) : null].filter(Boolean).join(" · ") || "—"}</td>
                <td>{n.title ?? "—"}</td><td>{n.body ?? ""}</td></tr>
            ))}</tbody>
          </table></div>
        )}
        <details>
          <summary>Add field note</summary>
          <form action={addFieldNote} className="form-grid">
            <label><span>Date</span><input name="note_date" type="date" required /></label>
            <label><span>Type</span><select name="note_type"><Opts items={["General", "Progress", "Issue", "Coordination", "Safety", "Delivery", "Other"]} /></select></label>
            <label><span>Floor</span><select name="floor"><NoneOpts items={FLOORS.map((f) => ({ id: f, label: f }))} noneLabel="Unassigned" /></select></label>
            <label><span>Room</span><select name="room_id"><NoneOpts items={roomOpts} noneLabel="Unassigned" /></select></label>
            <label><span>Title</span><input name="title" placeholder="Optional short label" /></label>
            <label className="span-2"><span>Note</span><textarea name="body" placeholder="What did you see, confirm or need to remember?" /></label>
            <div><button className="primary-button" type="submit">Add field note</button></div>
          </form>
        </details>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Open field observations</h2>
          <p className="muted">Problems, delays, owner observations, quality concerns and safety issues.</p></div>
          <Link className="small-button" href="/field/observations">Full register ({openObs.length} open)</Link></div>
        {openObs.length === 0 ? <p className="muted">No open observations.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Obs.</th><th>Type</th><th>Priority</th><th>Room</th><th>Vendor</th><th>Title</th><th>Responsible</th><th>Due</th><th>Status</th></tr></thead>
            <tbody>{openObs.map((o) => (
              <tr key={o.id}>
                <td>{o.observationNo ?? "—"}</td><td>{o.observationType}</td>
                <td><Pill tone={o.severity === "Critical" || o.severity === "High" ? "danger" : undefined}>{o.severity}</Pill></td>
                <td>{o.roomId ? roomName.get(o.roomId) ?? "—" : "—"}</td>
                <td>{o.vendorId ? vendorName.get(o.vendorId) ?? "—" : "—"}</td>
                <td>{o.title}</td><td>{o.responsibleParty ?? "—"}</td><td>{fmtDate(o.dueDate)}</td>
                <td>
                  <form action={updateObservation}>
                    <input type="hidden" name="id" value={o.id} />
                    <select name="status" defaultValue={o.status}><Opts items={OBS_STATUSES} /></select>
                    <button className="small-button" type="submit">Save</button>
                  </form>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <details>
          <summary>Add field observation</summary>
          <form action={addObservation} className="form-grid">
            <label><span>Type</span><select name="observation_type"><Opts items={["Owner Observation", "Quality", "Delay", "Coordination", "Damage", "Safety", "Access", "Housekeeping", "Other"]} /></select></label>
            <label><span>Severity</span><select name="severity"><Opts items={["Low", "Normal", "High", "Critical"]} /></select></label>
            <label><span>Floor</span><select name="floor"><NoneOpts items={FLOORS.map((f) => ({ id: f, label: f }))} noneLabel="Unassigned" /></select></label>
            <label><span>Room</span><select name="room_id"><NoneOpts items={roomOpts} noneLabel="Unassigned" /></select></label>
            <label><span>Vendor</span><select name="vendor_id"><NoneOpts items={vendorOpts} noneLabel="Unassigned" /></select></label>
            <label><span>Schedule task</span><select name="schedule_task_id"><NoneOpts items={taskOpts} noneLabel="Unassigned" /></select></label>
            <label><span>Responsible party</span><input name="responsible_party" placeholder="GC / electrician / owner" /></label>
            <label><span>Due date</span><input name="due_date" type="date" /></label>
            <label><span>Title</span><input name="title" required placeholder="Concise field issue" /></label>
            <label className="span-2"><span>Description</span><textarea name="description" placeholder="What you observed, where, and why it matters" /></label>
            <div><button className="primary-button" type="submit">Add observation</button></div>
          </form>
        </details>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Inspection register</h2>
          <p className="muted">Building, MEP, special and owner-quality inspections.</p></div></div>
        {inspectionRows.length === 0 ? <p className="muted">No inspections scheduled.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Inspection</th><th>Type</th><th>Area</th><th>Scheduled</th><th>Result</th></tr></thead>
            <tbody>{inspectionRows.map((i) => (
              <tr key={i.id}>
                <td>{i.title}</td><td>{i.inspectionType}</td>
                <td>{i.roomId ? roomName.get(i.roomId) ?? "—" : i.floor ?? "—"}</td>
                <td>{fmtDate(i.scheduledDate)}</td>
                <td>
                  <form action={updateInspection}>
                    <input type="hidden" name="id" value={i.id} />
                    <select name="status" defaultValue={i.status}><Opts items={["Draft", "Requested", "Scheduled", "Complete"]} /></select>
                    <select name="result" defaultValue={i.result}><Opts items={["Pending", "Passed", "Conditional", "Failed"]} /></select>
                    <button className="small-button" type="submit">Save</button>
                  </form>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <details>
          <summary>Schedule inspection</summary>
          <form action={addInspection} className="form-grid">
            <label><span>Inspection type</span><select name="inspection_type"><Opts items={["Building", "Plumbing", "Electrical", "Mechanical", "Fire", "Special", "Quality", "Pre Close", "Final", "Other"]} /></select></label>
            <label><span>Status</span><select name="status"><Opts items={["Draft", "Requested", "Scheduled"]} /></select></label>
            <label><span>Title</span><input name="title" required placeholder="2nd floor plumbing rough inspection" /></label>
            <label><span>Room</span><select name="room_id"><NoneOpts items={roomOpts} noneLabel="Unassigned" /></select></label>
            <label><span>Authority / agency</span><input name="authority" /></label>
            <label><span>Inspector</span><input name="inspector_name" /></label>
            <label><span>Requested date</span><input name="requested_date" type="date" /></label>
            <label><span>Scheduled date</span><input name="scheduled_date" type="date" /></label>
            <div><button className="primary-button" type="submit">Create inspection</button></div>
          </form>
        </details>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Punch list</h2>
          <p className="muted">Every deficiency stays open until completion evidence is verified and finally accepted.</p></div></div>
        {punch.length === 0 ? <p className="muted">No punch items yet.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Punch</th><th>Priority</th><th>Area</th><th>Vendor</th><th>Title</th><th>Due</th><th>Status</th></tr></thead>
            <tbody>{punch.map((i) => (
              <tr key={i.id}>
                <td>P-{String(i.punchNo ?? 0).padStart(3, "0")}</td><td>{i.priority}</td>
                <td>{i.roomId ? roomName.get(i.roomId) ?? "—" : "—"}</td>
                <td>{i.vendorId ? vendorName.get(i.vendorId) ?? "—" : "—"}</td>
                <td>{i.title}</td><td>{fmtDate(i.dueDate)}</td>
                <td>
                  <form action={updatePunchItem}>
                    <input type="hidden" name="id" value={i.id} />
                    <select name="status" defaultValue={i.status}><Opts items={PUNCH_STATUSES} /></select>
                    <button className="small-button" type="submit">Save</button>
                  </form>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <details>
          <summary>Create punch item</summary>
          <form action={addPunchItem} className="form-grid">
            <label><span>Category</span><select name="category"><Opts items={["Quality", "Finish", "Damage", "Incomplete", "Cleanup", "Testing", "Safety", "Documentation", "Other"]} /></select></label>
            <label><span>Priority</span><select name="priority"><Opts items={["Low", "Normal", "High", "Critical"]} /></select></label>
            <label><span>Room</span><select name="room_id"><NoneOpts items={roomOpts} noneLabel="Unassigned" /></select></label>
            <label><span>Vendor</span><select name="vendor_id"><NoneOpts items={vendorOpts} noneLabel="Unassigned" /></select></label>
            <label><span>Schedule task</span><select name="schedule_task_id"><NoneOpts items={taskOpts} noneLabel="Unassigned" /></select></label>
            <label><span>Due date</span><input name="due_date" type="date" /></label>
            <label><span>Title</span><input name="title" required /></label>
            <label><span>Responsible party</span><input name="responsible_party" /></label>
            <label className="span-2"><span>Description</span><textarea name="description" /></label>
            <div><button className="primary-button" type="submit">Create punch item</button></div>
          </form>
        </details>
      </section>
    </>
  );
}
