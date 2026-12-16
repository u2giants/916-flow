import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { fmtDate } from "@/lib/queries/build";
import { Empty, NoneOpts, Tabs, DECISION_TABS } from "@/components/build/ui";
import { uploadEvidence } from "@/components/build/actions";

export default async function EvidencePage() {
  const p = await requireProject();
  const db = await getDb();
  const pid = p.id;
  const [rfis, submittals, decisions, files] = await Promise.all([
    db.select().from(schema.rfis).where(eq(schema.rfis.projectId, pid)).orderBy(desc(schema.rfis.createdAt)),
    db.select().from(schema.submittals).where(eq(schema.submittals.projectId, pid)).orderBy(desc(schema.submittals.createdAt)),
    db.select().from(schema.projectDecisions).where(eq(schema.projectDecisions.projectId, pid)).orderBy(desc(schema.projectDecisions.createdAt)),
    db.select().from(schema.evidenceFiles).where(eq(schema.evidenceFiles.projectId, pid)).orderBy(desc(schema.evidenceFiles.createdAt)),
  ]);
  const hasRecords = rfis.length + submittals.length + decisions.length > 0;
  const label = (type: string, id: string) => {
    if (type === "rfi") return rfis.find((r) => r.id === id)?.rfiNo ?? "RFI";
    if (type === "submittal") return submittals.find((s) => s.id === id)?.submittalNo ?? "Submittal";
    return decisions.find((d) => d.id === id)?.decisionNo ?? "Decision";
  };

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">APPROVAL EVIDENCE</p>
          <h1>Approval evidence &amp; attachments</h1>
          <p className="muted">Upload shop drawings, samples, marked-up PDFs, screenshots, photos and approval evidence to the exact workflow record.</p>
        </div>
      </header>
      <Tabs active="/decisions/files" items={DECISION_TABS} />

      {!hasRecords ? <Empty>Create an RFI, submittal or decision first. Evidence attaches to one of those records.</Empty> : null}

      {rfis.length > 0 ? (
        <section className="panel">
          <h2>Upload evidence to an RFI</h2>
          <form action={uploadEvidence} className="form-grid">
            <input type="hidden" name="link_type" value="rfi" />
            <label><span>RFI</span><select name="link_id" required><NoneOpts items={rfis.map((r) => ({ id: r.id, label: `${r.rfiNo} · ${r.title}` }))} noneLabel="Choose RFI" /></select></label>
            <label><span>Caption</span><input name="caption" /></label>
            <label className="span-2"><span>Files</span><input name="evidence" type="file" multiple /></label>
            <div><button className="primary-button" type="submit">Upload</button></div>
          </form>
        </section>
      ) : null}

      {submittals.length > 0 ? (
        <section className="panel">
          <h2>Upload evidence to a submittal</h2>
          <form action={uploadEvidence} className="form-grid">
            <input type="hidden" name="link_type" value="submittal" />
            <label><span>Submittal</span><select name="link_id" required><NoneOpts items={submittals.map((s) => ({ id: s.id, label: `${s.submittalNo} · ${s.title}` }))} noneLabel="Choose submittal" /></select></label>
            <label><span>Caption</span><input name="caption" /></label>
            <label className="span-2"><span>Files</span><input name="evidence" type="file" multiple /></label>
            <div><button className="primary-button" type="submit">Upload</button></div>
          </form>
        </section>
      ) : null}

      {decisions.length > 0 ? (
        <section className="panel">
          <h2>Upload evidence to a decision</h2>
          <form action={uploadEvidence} className="form-grid">
            <input type="hidden" name="link_type" value="decision" />
            <label><span>Decision</span><select name="link_id" required><NoneOpts items={decisions.map((d) => ({ id: d.id, label: `${d.decisionNo} · ${d.title}` }))} noneLabel="Choose decision" /></select></label>
            <label><span>Caption</span><input name="caption" /></label>
            <label className="span-2"><span>Files</span><input name="evidence" type="file" multiple /></label>
            <div><button className="primary-button" type="submit">Upload</button></div>
          </form>
        </section>
      ) : null}

      <section className="panel">
        <h2>Recent evidence</h2>
        {files.length === 0 ? <p className="muted">No workflow evidence uploaded yet.</p> : (
          <ul>{files.map((f) => (
            <li key={f.id}>
              <a href={f.filePath} target="_blank" rel="noreferrer">{f.caption ?? f.fileName}</a> · {f.linkType} {label(f.linkType, f.linkId)} · {fmtDate(f.createdAt)}
            </li>
          ))}</ul>
        )}
      </section>
    </>
  );
}
