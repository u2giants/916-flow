import Link from "next/link";
import { asc, desc, eq, gte, ilike, lte, or } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { buildLookups, fmtDate, isOverdue } from "@/lib/queries/build";
import { DECISION_TABS, Empty, NoneOpts, Opts, Pill, Tabs } from "@/components/build/ui";
import { addRfi, updateRfi } from "@/components/build/actions";

const RFI_STATUSES = ["Draft", "Open", "Answered", "Closed", "Cancelled"];
const PARTIES = ["Owner", "Designer", "Architect", "Gc", "Vendor", "Shared", "Tbd"];
const COST = ["None", "Unknown", "Potential", "Confirmed"];

export default async function RfisPage({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; party?: string; room?: string; from?: string; to?: string; sort?: string; overdue?: string }>;
}) {
  const p = await requireProject();
  const sp = await searchParams;
  const db = await getDb();
  const pid = p.id;
  const conds = [eq(schema.rfis.projectId, pid)];
  if (sp.q) conds.push(or(ilike(schema.rfis.rfiNo, `%${sp.q}%`), ilike(schema.rfis.title, `%${sp.q}%`), ilike(schema.rfis.question, `%${sp.q}%`))!);
  if (sp.status) conds.push(eq(schema.rfis.status, sp.status));
  if (sp.party) conds.push(eq(schema.rfis.responsibleParty, sp.party));
  if (sp.room) conds.push(eq(schema.rfis.roomId, sp.room));
  if (sp.from) conds.push(gte(schema.rfis.dueDate, sp.from));
  if (sp.to) conds.push(lte(schema.rfis.dueDate, sp.to));
  const order = sp.sort === "oldest" ? asc(schema.rfis.createdAt) : sp.sort === "due" ? asc(schema.rfis.dueDate) : desc(schema.rfis.createdAt);

  const [lk, rows] = await Promise.all([
    buildLookups(pid),
    db.select().from(schema.rfis).where(eq(schema.rfis.projectId, pid)).orderBy(order),
  ]);
  const filtered = rows.filter((r) => {
    if (sp.q && !`${r.rfiNo} ${r.title} ${r.question ?? ""}`.toLowerCase().includes(sp.q.toLowerCase())) return false;
    if (sp.status && r.status !== sp.status) return false;
    if (sp.party && r.responsibleParty !== sp.party) return false;
    if (sp.room && r.roomId !== sp.room) return false;
    if (sp.overdue === "on" && !isOverdue(r.dueDate, r.status === "Closed" || r.status === "Answered" || r.status === "Cancelled")) return false;
    return true;
  });
  const roomOpts = lk.rooms.map((r) => ({ id: r.id, label: r.name }));
  const budgetOpts = lk.budgetLines.map((b) => ({ id: b.id, label: b.description }));

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">PROJECT CONTROLS · RFI</p>
          <h1>Requests for Information</h1>
          <p className="muted">Formal questions stay separate from owner/design choices. Each RFI has one number, one current responsibility, response history and an explicit official response.</p>
        </div>
        <span className="source-badge">{filtered.length} matching RFIs</span>
      </header>
      <Tabs active="/decisions/rfis" items={DECISION_TABS} />

      <section className="panel">
        <div className="panel-title"><div><h2>Search &amp; filter</h2>
          <p className="muted">Filters apply across the full register.</p></div></div>
        <form method="get" className="form-grid">
          <label><span>Search</span><input name="q" defaultValue={sp.q ?? ""} placeholder="Number, title or detail" /></label>
          <label><span>Status</span><select name="status" defaultValue={sp.status ?? ""}><option value="">All</option><Opts items={RFI_STATUSES} /></select></label>
          <label><span>Responsible</span><select name="party" defaultValue={sp.party ?? ""}><option value="">All</option><Opts items={PARTIES} /></select></label>
          <label><span>Room</span><select name="room" defaultValue={sp.room ?? ""}><NoneOpts items={roomOpts} noneLabel="All" /></select></label>
          <label><span>Due from</span><input name="from" type="date" defaultValue={sp.from ?? ""} /></label>
          <label><span>Due through</span><input name="to" type="date" defaultValue={sp.to ?? ""} /></label>
          <label><span>Sort</span>
            <select name="sort" defaultValue={sp.sort ?? "newest"}>
              <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="due">Earliest due</option>
            </select>
          </label>
          <label><input type="checkbox" name="overdue" defaultChecked={sp.overdue === "on"} /> Overdue only</label>
          <div><button className="small-button" type="submit">Apply filters</button> <Link className="small-button" href="/decisions/rfis">Clear</Link></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>RFI register</h2>
          <p className="muted">Open a row to respond, change responsibility or close it.</p></div></div>
        {filtered.length === 0 ? <Empty>No RFIs match. Create the first one below.</Empty> : filtered.map((r) => (
          <form key={r.id} action={updateRfi} className="panel form-grid">
            <input type="hidden" name="id" value={r.id} />
            <div className="span-2">
              <strong>{r.rfiNo} · {r.title}</strong>{" "}
              <Pill>{r.status}</Pill>{isOverdue(r.dueDate, r.status === "Closed" || r.status === "Answered") ? <Pill tone="danger">Overdue</Pill> : null}
              <p className="muted">{r.question ?? ""} · due {fmtDate(r.dueDate)} · room {lk.rooms.find((x) => x.id === r.roomId)?.name ?? "—"}</p>
            </div>
            <label><span>Status</span><select name="status" defaultValue={r.status}><Opts items={RFI_STATUSES} /></select></label>
            <label><span>Responsible</span><select name="responsible_party" defaultValue={r.responsibleParty}><Opts items={PARTIES} /></select></label>
            <label><span>Due date</span><input name="due_date" type="date" defaultValue={r.dueDate ?? ""} /></label>
            <label><span>Cost impact</span><select name="cost_impact_status" defaultValue={r.costImpactStatus}><Opts items={COST} /></select></label>
            <label className="span-2"><span>Official response</span><textarea name="official_response" defaultValue={r.officialResponse ?? ""} /></label>
            <div><button className="small-button" type="submit">Save</button></div>
          </form>
        ))}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>New RFI</h2>
          <p className="muted">Create the formal question first; a response is recorded on the row above.</p></div></div>
        <form action={addRfi} className="form-grid">
          <label><span>Subject</span><input name="title" required /></label>
          <label><span>Responsible</span><select name="responsible_party" defaultValue="Tbd"><Opts items={PARTIES} /></select></label>
          <label className="span-2"><span>Question</span><textarea name="question" /></label>
          <label><span>Due date</span><input name="due_date" type="date" /></label>
          <label><span>Room</span><select name="room_id"><NoneOpts items={roomOpts} noneLabel="No room" /></select></label>
          <label><span>Budget</span><select name="budget_line_id"><NoneOpts items={budgetOpts} noneLabel="No budget link" /></select></label>
          <label><span>Cost impact</span><select name="cost_impact_status" defaultValue="None"><Opts items={COST} /></select></label>
          <div><button className="primary-button" type="submit">Create RFI</button></div>
        </form>
      </section>
    </>
  );
}
