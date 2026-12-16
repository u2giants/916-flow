import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { buildLookups, fmtDate } from "@/lib/queries/build";
import { DECISION_TABS, Empty, NoneOpts, Opts, Pill, Tabs } from "@/components/build/ui";
import { addCorrespondence, updateCorrespondence } from "@/components/build/actions";

const TYPES = ["Letter", "Email Record", "Notice", "Memo", "Other"];
const DIRECTIONS = ["Outgoing", "Incoming", "Internal"];
const STATUSES = ["Draft", "Issued", "Distributed", "Responded", "Closed"];

export default async function CorrespondencePage() {
  const p = await requireProject();
  const db = await getDb();
  const pid = p.id;
  const [lk, rows] = await Promise.all([
    buildLookups(pid),
    db.select().from(schema.correspondence).where(eq(schema.correspondence.projectId, pid)).orderBy(desc(schema.correspondence.createdAt)),
  ]);
  const roomOpts = lk.rooms.map((r) => ({ id: r.id, label: r.name }));
  const budgetOpts = lk.budgetLines.map((b) => ({ id: b.id, label: b.description }));
  const taskOpts = lk.tasks.map((t) => ({ id: t.id, label: t.name }));

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">PROJECT CONTROLS · CORRESPONDENCE</p>
          <h1>Formal Correspondence</h1>
          <p className="muted">Letters, notices, recorded email and formal memos are issued records, not comments.</p>
        </div>
        <span className="source-badge">{rows.length} records</span>
      </header>
      <Tabs active="/decisions/correspondence" items={DECISION_TABS} />

      <section className="panel">
        <div className="panel-title"><div><h2>Correspondence register</h2>
          <p className="muted">Draft, issue, distribute and preserve response history.</p></div></div>
        {rows.length === 0 ? <Empty>No correspondence yet. Draft one below.</Empty> : rows.map((c) => (
          <form key={c.id} action={updateCorrespondence} className="panel form-grid">
            <input type="hidden" name="id" value={c.id} />
            <div className="span-2">
              <strong>{c.correspondenceNo} · {c.subject}</strong> <Pill>{c.correspondenceType}</Pill> <span className="muted">{c.direction} · {c.senderName ?? "—"} · due {fmtDate(c.dueDate)} · issued {fmtDate(c.issuedAt)}</span>
              {c.body ? <p>{c.body}</p> : null}
            </div>
            <label><span>Status</span><select name="status" defaultValue={c.status}><Opts items={STATUSES} /></select></label>
            <div><button className="small-button" type="submit">Save</button></div>
          </form>
        ))}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>New Correspondence</h2>
          <p className="muted">Create a draft first. Issue and distribution are deliberate steps on the record.</p></div></div>
        <form action={addCorrespondence} className="form-grid">
          <label><span>Type</span><select name="correspondence_type"><Opts items={TYPES} /></select></label>
          <label><span>Direction</span><select name="direction"><Opts items={DIRECTIONS} /></select></label>
          <label><span>Subject</span><input name="subject" required /></label>
          <label><span>Sender name</span><input name="sender_name" /></label>
          <label className="span-2"><span>Body</span><textarea name="body" /></label>
          <label><span>Due date</span><input name="due_date" type="date" /></label>
          <label><input type="checkbox" name="response_requested" /> Response requested</label>
          <label><span>Room</span><select name="room_id"><NoneOpts items={roomOpts} noneLabel="No room" /></select></label>
          <label><span>Budget</span><select name="budget_line_id"><NoneOpts items={budgetOpts} noneLabel="No budget link" /></select></label>
          <label><span>Schedule</span><select name="schedule_task_id"><NoneOpts items={taskOpts} noneLabel="No schedule link" /></select></label>
          <div><button className="primary-button" type="submit">Create draft</button></div>
        </form>
      </section>
    </>
  );
}
