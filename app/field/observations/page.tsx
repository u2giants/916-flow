import Link from "next/link";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { buildLookups, fmtDate, FLOORS } from "@/lib/queries/build";
import { Empty, NoneOpts, Opts, Pill, Tabs } from "@/components/build/ui";
import { addObservation, updateObservation } from "@/components/build/actions";

const STATUSES = ["Open", "Monitoring", "Resolved", "Closed", "Void"];
const TYPES = ["Owner Observation", "Quality", "Delay", "Coordination", "Damage", "Safety", "Access", "Housekeeping", "Other"];
const FIELD_TABS = [
  { href: "/field/control", label: "Today" },
  { href: "/field", label: "Daily Logs & Quality" },
  { href: "/field/observations", label: "Observations" },
  { href: "/field/photos", label: "Photos" },
];

export default async function ObservationsPage({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; type?: string; severity?: string; floor?: string; room?: string }>;
}) {
  const p = await requireProject();
  const sp = await searchParams;
  const db = await getDb();
  const pid = p.id;
  const conds = [eq(schema.observations.projectId, pid)];
  if (sp.status) conds.push(eq(schema.observations.status, sp.status));
  if (sp.type) conds.push(eq(schema.observations.observationType, sp.type));
  if (sp.severity) conds.push(eq(schema.observations.severity, sp.severity));
  if (sp.floor) conds.push(eq(schema.observations.floor, sp.floor));
  if (sp.room) conds.push(eq(schema.observations.roomId, sp.room));
  if (sp.q) conds.push(or(ilike(schema.observations.title, `%${sp.q}%`), ilike(schema.observations.description, `%${sp.q}%`))!);

  const [lk, rows] = await Promise.all([
    buildLookups(pid),
    db.select().from(schema.observations).where(and(...conds)).orderBy(desc(schema.observations.createdAt)),
  ]);
  const roomName = new Map(lk.rooms.map((r) => [r.id, r.name]));
  const vendorName = new Map(lk.vendors.map((v) => [v.id, v.name]));
  const roomOpts = lk.rooms.map((r) => ({ id: r.id, label: r.name }));

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">FIELD CONTROL</p>
          <h1>Observation register</h1>
          <p className="muted">Search the full history of field observations, responsibility, corrective evidence and closure.</p>
        </div>
      </header>
      <Tabs active="/field/observations" items={FIELD_TABS} />

      <section className="panel">
        <form method="get" className="form-grid">
          <label><span>Search</span><input name="q" defaultValue={sp.q ?? ""} /></label>
          <label><span>Status</span><select name="status" defaultValue={sp.status ?? ""}><option value="">All</option><Opts items={STATUSES} /></select></label>
          <label><span>Type</span><select name="type" defaultValue={sp.type ?? ""}><option value="">All</option><Opts items={TYPES} /></select></label>
          <label><span>Severity</span><select name="severity" defaultValue={sp.severity ?? ""}><option value="">All</option><Opts items={["Low", "Normal", "High", "Critical"]} /></select></label>
          <label><span>Floor</span><select name="floor" defaultValue={sp.floor ?? ""}><option value="">All</option><Opts items={FLOORS} /></select></label>
          <label><span>Room</span><select name="room" defaultValue={sp.room ?? ""}><NoneOpts items={roomOpts} noneLabel="All" /></select></label>
          <div><button className="small-button" type="submit">Apply filters</button> <Link className="small-button" href="/field/observations">Clear</Link></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>{rows.length} matching observations</h2></div></div>
        {rows.length === 0 ? <Empty>No observations match. Add one below, or log one from the Field page.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Observation</th><th>Type / severity</th><th>Location</th><th>Responsible</th><th>Due</th><th>Vendor</th><th>Status</th><th>Closure note</th></tr></thead>
            <tbody>{rows.map((o) => (
              <tr key={o.id}>
                <td>OBS-{String(o.observationNo ?? 0).padStart(3, "0")} · {o.title}</td>
                <td>{o.observationType} · <Pill tone={o.severity === "Critical" || o.severity === "High" ? "danger" : undefined}>{o.severity}</Pill></td>
                <td>{[o.floor, o.roomId ? roomName.get(o.roomId) : null].filter(Boolean).join(" · ") || "—"}</td>
                <td>{o.responsibleParty ?? "—"}</td>
                <td>{fmtDate(o.dueDate)}</td>
                <td>{o.vendorId ? vendorName.get(o.vendorId) ?? "—" : "—"}</td>
                <td>
                  <form action={updateObservation} className="form-grid">
                    <input type="hidden" name="id" value={o.id} />
                    <select name="status" defaultValue={o.status}><Opts items={STATUSES} /></select>
                    <input name="closure_note" defaultValue={o.closureNote ?? ""} placeholder="Closure evidence" />
                    <button className="small-button" type="submit">Save</button>
                  </form>
                </td>
                <td>{o.closedAt ? `Closed ${fmtDate(o.closedAt)}` : "—"}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Add field observation</h2></div></div>
        <form action={addObservation} className="form-grid">
          <label><span>Type</span><select name="observation_type"><Opts items={TYPES} /></select></label>
          <label><span>Severity</span><select name="severity"><Opts items={["Low", "Normal", "High", "Critical"]} /></select></label>
          <label><span>Floor</span><select name="floor"><NoneOpts items={FLOORS.map((f) => ({ id: f, label: f }))} noneLabel="Unassigned" /></select></label>
          <label><span>Room</span><select name="room_id"><NoneOpts items={roomOpts} noneLabel="Unassigned" /></select></label>
          <label><span>Vendor</span><select name="vendor_id"><NoneOpts items={lk.vendors.map((v) => ({ id: v.id, label: v.name }))} noneLabel="Unassigned" /></select></label>
          <label><span>Responsible party</span><input name="responsible_party" /></label>
          <label><span>Due date</span><input name="due_date" type="date" /></label>
          <label><span>Title</span><input name="title" required /></label>
          <label className="span-2"><span>Description</span><textarea name="description" /></label>
          <div><button className="primary-button" type="submit">Add observation</button></div>
        </form>
      </section>
    </>
  );
}
