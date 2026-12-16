import Link from "next/link";
import { desc, eq, ilike, or, and } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { buildLookups, fmtDate } from "@/lib/queries/build";
import { DECISION_TABS, Empty, NoneOpts, Opts, Pill, Tabs } from "@/components/build/ui";
import { addSubmittal, updateSubmittal } from "@/components/build/actions";

const STATUSES = ["Draft", "Submitted", "Under Review", "Approved", "Approved As Noted", "Revise Resubmit", "Rejected", "Closed", "Cancelled"];
const TYPES = ["Shop Drawing", "Material Sample", "Product Data", "Mockup", "Finish Sample", "Other"];
const REVIEW = ["Not Required", "Pending", "Approved", "Approved As Noted", "Rejected", "Revision Required"];

export default async function SubmittalsPage({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; type?: string; vendor?: string }>;
}) {
  const p = await requireProject();
  const sp = await searchParams;
  const db = await getDb();
  const pid = p.id;
  const conds = [eq(schema.submittals.projectId, pid)];
  if (sp.status) conds.push(eq(schema.submittals.status, sp.status));
  if (sp.type) conds.push(eq(schema.submittals.submittalType, sp.type));
  if (sp.vendor) conds.push(eq(schema.submittals.vendorId, sp.vendor));
  if (sp.q) conds.push(or(ilike(schema.submittals.title, `%${sp.q}%`), ilike(schema.submittals.submittalNo, `%${sp.q}%`))!);
  const [lk, rows] = await Promise.all([
    buildLookups(pid),
    db.select().from(schema.submittals).where(and(...conds)).orderBy(desc(schema.submittals.createdAt)),
  ]);
  const vendorOpts = lk.vendors.map((v) => ({ id: v.id, label: v.name }));
  const vendorName = new Map(lk.vendors.map((v) => [v.id, v.name]));

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">PROJECT CONTROLS · SUBMITTALS</p>
          <h1>Submittals &amp; samples</h1>
          <p className="muted">Shop drawings, product data, samples and mockups move through a defined review workflow with reviewer status and dates.</p>
        </div>
        <span className="source-badge">{rows.length} submittals</span>
      </header>
      <Tabs active="/decisions/submittals" items={DECISION_TABS} />

      <section className="panel">
        <form method="get" className="form-grid">
          <label><span>Search</span><input name="q" defaultValue={sp.q ?? ""} placeholder="Number or title" /></label>
          <label><span>Status</span><select name="status" defaultValue={sp.status ?? ""}><option value="">All</option><Opts items={STATUSES} /></select></label>
          <label><span>Type</span><select name="type" defaultValue={sp.type ?? ""}><option value="">All</option><Opts items={TYPES} /></select></label>
          <label><span>Vendor</span><select name="vendor" defaultValue={sp.vendor ?? ""}><NoneOpts items={vendorOpts} noneLabel="All" /></select></label>
          <div><button className="small-button" type="submit">Apply</button> <Link className="small-button" href="/decisions/submittals">Clear</Link></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Submittal register</h2>
          <p className="muted">Update status and each reviewer’s disposition on the row.</p></div></div>
        {rows.length === 0 ? <Empty>No submittals match. Create one below.</Empty> : rows.map((s) => (
          <form key={s.id} action={updateSubmittal} className="panel form-grid">
            <input type="hidden" name="id" value={s.id} />
            <div className="span-2">
              <strong>{s.submittalNo} · {s.title}</strong> <Pill>{s.submittalType}</Pill> <span className="muted">{vendorName.get(s.vendorId ?? "") ?? "No vendor"} · due {fmtDate(s.dueDate)}</span>
            </div>
            <label><span>Status</span><select name="status" defaultValue={s.status}><Opts items={STATUSES} /></select></label>
            <label><span>Architect</span><select name="architect_status" defaultValue={s.architectStatus}><Opts items={REVIEW} /></select></label>
            <label><span>Designer</span><select name="designer_status" defaultValue={s.designerStatus}><Opts items={REVIEW} /></select></label>
            <label><span>Owner</span><select name="owner_status" defaultValue={s.ownerStatus}><Opts items={REVIEW} /></select></label>
            <label><span>Due date</span><input name="due_date" type="date" defaultValue={s.dueDate ?? ""} /></label>
            <label className="span-2"><span>Notes</span><input name="notes" defaultValue={s.notes ?? ""} /></label>
            <div><button className="small-button" type="submit">Save</button></div>
          </form>
        ))}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>New Submittal</h2>
          <p className="muted">Create the package; review and distribution follow on the row above.</p></div></div>
        <form action={addSubmittal} className="form-grid">
          <label><span>Title</span><input name="title" required /></label>
          <label><span>Type</span><select name="submittal_type"><Opts items={TYPES} /></select></label>
          <label><span>Submitter / vendor</span><select name="vendor_id"><NoneOpts items={vendorOpts} noneLabel="Unassigned" /></select></label>
          <label><span>Architect review</span><select name="architect_status" defaultValue="Not Required"><Opts items={REVIEW} /></select></label>
          <label><span>Designer review</span><select name="designer_status" defaultValue="Not Required"><Opts items={REVIEW} /></select></label>
          <label><span>Owner review</span><select name="owner_status" defaultValue="Not Required"><Opts items={REVIEW} /></select></label>
          <label className="span-2"><span>Notes</span><textarea name="notes" /></label>
          <div><button className="primary-button" type="submit">Create Submittal</button></div>
        </form>
      </section>
    </>
  );
}
