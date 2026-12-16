import Link from "next/link";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { fmtDate, isOverdue } from "@/lib/queries/build";
import { DECISION_TABS, Metric, Tabs } from "@/components/build/ui";

export default async function ProjectControlsPage() {
  const p = await requireProject();
  const db = await getDb();
  const pid = p.id;
  const [rfis, submittals, decisions, correspondence, meetings] = await Promise.all([
    db.select().from(schema.rfis).where(eq(schema.rfis.projectId, pid)),
    db.select().from(schema.submittals).where(eq(schema.submittals.projectId, pid)),
    db.select().from(schema.projectDecisions).where(eq(schema.projectDecisions.projectId, pid)),
    db.select().from(schema.correspondence).where(eq(schema.correspondence.projectId, pid)),
    db.select().from(schema.meetings).where(eq(schema.meetings.projectId, pid)),
  ]);
  const openRfis = rfis.filter((r) => r.status === "Open" || r.status === "Draft");
  const overdueRfis = rfis.filter((r) => isOverdue(r.dueDate, r.status === "Closed" || r.status === "Cancelled" || r.status === "Answered"));
  const openSubs = submittals.filter((s) => s.status !== "Closed" && s.status !== "Approved");
  const openDecisions = decisions.filter((d) => d.status === "Open");
  const overdueDecisions = decisions.filter((d) => isOverdue(d.dueDate, d.status !== "Open"));
  const draftCorr = correspondence.filter((c) => c.status === "Draft");
  const needResponse = correspondence.filter((c) => c.responseRequested && c.status !== "Closed" && c.status !== "Responded");

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">PROJECT CONTROLS</p>
          <h1>Formal controls</h1>
          <p className="muted">Attention first. RFIs, submittals, decisions, correspondence and meetings keep their own workflow while sharing identity and responsibility.</p>
        </div>
      </header>
      <Tabs active="/decisions" items={DECISION_TABS} />

      <section className="panel">
        <div className="panel-title"><div><h2>Attention</h2>
          <p className="muted">Formal records that need a response, review, decision or closeout.</p></div></div>
        <div className="metric-grid">
          <Link href="/decisions/rfis"><Metric label="Open RFIs" value={openRfis.length} note={`${overdueRfis.length} overdue`} /></Link>
          <Link href="/decisions/submittals"><Metric label="Submittals in review" value={openSubs.length} /></Link>
          <Link href="/decisions/project-decisions"><Metric label="Open decisions" value={openDecisions.length} note={`${overdueDecisions.length} overdue`} /></Link>
          <Link href="/decisions/correspondence"><Metric label="Correspondence" value={correspondence.length} note={`${draftCorr.length} drafts · ${needResponse.length} awaiting response`} /></Link>
          <Link href="/decisions/meetings"><Metric label="Meetings" value={meetings.length} note="records with minutes and actions" /></Link>
          <Link href="/decisions/files"><Metric label="Approval evidence" value="Files" note="Shop drawings, samples, photos and formal evidence" /></Link>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Overdue items</h2></div></div>
        {overdueRfis.length + overdueDecisions.length === 0 ? <p className="muted">Nothing overdue.</p> : (
          <ul>
            {overdueRfis.map((r) => <li key={`r-${r.id}`}><Link href="/decisions/rfis">{r.rfiNo} · {r.title}</Link> — due {fmtDate(r.dueDate)}</li>)}
            {overdueDecisions.map((d) => <li key={`d-${d.id}`}><Link href="/decisions/project-decisions">{d.decisionNo} · {d.title}</Link> — due {fmtDate(d.dueDate)}</li>)}
          </ul>
        )}
      </section>
    </>
  );
}
