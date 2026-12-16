import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { buildLookups, fmtDate, isOverdue } from "@/lib/queries/build";
import { DECISION_TABS, Empty, NoneOpts, Opts, Pill, Tabs } from "@/components/build/ui";
import { addProjectDecision, updateProjectDecision } from "@/components/build/actions";

const STATUSES = ["Open", "Decided", "Deferred", "Cancelled"];
const PARTIES = ["Owner", "Designer", "Architect", "Gc", "Vendor", "Shared", "Tbd"];
const COST = ["None", "Unknown", "Potential", "Confirmed"];

export default async function ProjectDecisionsPage() {
  const p = await requireProject();
  const db = await getDb();
  const pid = p.id;
  const [lk, rows] = await Promise.all([
    buildLookups(pid),
    db.select().from(schema.projectDecisions).where(eq(schema.projectDecisions.projectId, pid)).orderBy(desc(schema.projectDecisions.createdAt)),
  ]);
  const roomOpts = lk.rooms.map((r) => ({ id: r.id, label: r.name }));
  const budgetOpts = lk.budgetLines.map((b) => ({ id: b.id, label: b.description }));

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">PROJECT CONTROLS · DECISIONS</p>
          <h1>Project Decisions</h1>
          <p className="muted">Formal owner and project decisions. Room and finish choices remain in the Design workspace.</p>
        </div>
        <span className="source-badge">{rows.filter((r) => r.status === "Open").length} open</span>
      </header>
      <Tabs active="/decisions/project-decisions" items={DECISION_TABS} />

      <section className="panel">
        <div className="panel-title"><div><h2>Decision log</h2>
          <p className="muted">Open, decided, deferred and cancelled project decisions.</p></div></div>
        {rows.length === 0 ? <Empty>No project decisions yet. Record one below.</Empty> : rows.map((d) => (
          <form key={d.id} action={updateProjectDecision} className="panel form-grid">
            <input type="hidden" name="id" value={d.id} />
            <div className="span-2">
              <strong>{d.decisionNo} · {d.title}</strong> <Pill>{d.status}</Pill>
              {isOverdue(d.dueDate, d.status !== "Open") ? <Pill tone="danger">Overdue</Pill> : null}
              <p className="muted">{d.context ?? ""} · due {fmtDate(d.dueDate)} · room {lk.rooms.find((r) => r.id === d.roomId)?.name ?? "—"}</p>
            </div>
            <label><span>Status</span><select name="status" defaultValue={d.status}><Opts items={STATUSES} /></select></label>
            <label><span>Responsible</span><select name="responsible_party" defaultValue={d.responsibleParty}><Opts items={PARTIES} /></select></label>
            <label><span>Due date</span><input name="due_date" type="date" defaultValue={d.dueDate ?? ""} /></label>
            <label><span>Cost impact</span><select name="cost_impact_status" defaultValue={d.costImpactStatus}><Opts items={COST} /></select></label>
            <label className="span-2"><span>Decision made</span><textarea name="decision" defaultValue={d.decision ?? ""} /></label>
            <div><button className="small-button" type="submit">Save</button></div>
          </form>
        ))}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>New Project Decision</h2>
          <p className="muted">Use this for owner or project decisions; use Design for room and finish choices.</p></div></div>
        <form action={addProjectDecision} className="form-grid">
          <label><span>Decision needed</span><input name="title" required /></label>
          <label><span>Responsible</span><select name="responsible_party" defaultValue="Owner"><Opts items={PARTIES} /></select></label>
          <label className="span-2"><span>Context</span><textarea name="context" /></label>
          <label><span>Due date</span><input name="due_date" type="date" /></label>
          <label><span>Room</span><select name="room_id"><NoneOpts items={roomOpts} noneLabel="No room" /></select></label>
          <label><span>Budget</span><select name="budget_line_id"><NoneOpts items={budgetOpts} noneLabel="No budget link" /></select></label>
          <label><span>Cost impact</span><select name="cost_impact_status" defaultValue="None"><Opts items={COST} /></select></label>
          <div><button className="primary-button" type="submit">Create Decision</button></div>
        </form>
      </section>
    </>
  );
}
