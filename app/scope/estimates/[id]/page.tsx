import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { buildLookups, fmtDate, fmtMoney, sumMoney } from "@/lib/queries/build";
import { NoneOpts, Opts } from "@/components/build/ui";
import { addEstimateLine, saveEstimateDetails, updateEstimateLine } from "@/components/build/actions";

const CLASSES = ["included", "excluded", "allowance", "alternate", "clarification", "budget", "provisional"];
const REVIEW = ["Unverified", "Needs Review", "Verified"];
const RESP = ["Gc", "Owner", "Architect", "Designer", "Vendor", "Shared", "Tbd"];

export default async function EstimateDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await requireProject();
  const db = await getDb();
  const [estimate] = await db.select().from(schema.estimates)
    .where(and(eq(schema.estimates.id, id), eq(schema.estimates.projectId, p.id))).limit(1);
  if (!estimate) notFound();

  const [lk, [detail], lines] = await Promise.all([
    buildLookups(p.id),
    db.select().from(schema.estimateDetails).where(eq(schema.estimateDetails.estimateId, id)).limit(1),
    db.select().from(schema.estimateLines)
      .where(and(eq(schema.estimateLines.estimateId, id), eq(schema.estimateLines.projectId, p.id)))
      .orderBy(asc(schema.estimateLines.lineNo)),
  ]);
  const lineSum = sumMoney(lines.map((l) => l.amount));
  const vendor = lk.vendors.find((v) => v.id === estimate.vendorId);
  const variance = detail?.total ? Number(detail.total) - lineSum : null;

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">ESTIMATE DETAIL</p>
          <h1>{detail?.estimateNumber ?? estimate.name}</h1>
          <p className="muted">{vendor ? `${vendor.name} · ` : ""}Revision {detail?.revisionLabel ?? estimate.revision ?? "—"}</p>
        </div>
        <Link className="small-button" href="/scope">← Reconciliation</Link>
      </header>

      <section className="panel">
        <div className="panel-title"><div><h2>Estimate header &amp; total reconciliation</h2>
          <p className="muted">Header totals remain source-controlled. Line edits intentionally create a visible variance instead of silently rewriting the proposal.</p></div></div>
        <div className="metric-grid">
          <article className="metric-card"><span className="eyebrow">Line sum</span><strong>{fmtMoney(lineSum)}</strong></article>
          <article className="metric-card"><span className="eyebrow">Proposal total</span><strong>{fmtMoney(detail?.total)}</strong></article>
          <article className="metric-card"><span className="eyebrow">Variance</span>
            <strong>{variance === null ? "Not reconciled" : variance === 0 ? "None" : fmtMoney(variance)}</strong></article>
        </div>
        <form action={saveEstimateDetails} className="form-grid">
          <input type="hidden" name="estimate_id" value={id} />
          <label><span>Estimate #</span><input name="estimate_number" defaultValue={detail?.estimateNumber ?? ""} /></label>
          <label><span>Job # / reference</span><input name="job_number" defaultValue={detail?.jobNumber ?? ""} /></label>
          <label><span>Issue date</span><input name="issue_date" type="date" defaultValue={detail?.issueDate ?? ""} /></label>
          <label><span>Valid until</span><input name="valid_until" type="date" defaultValue={detail?.validUntil ?? ""} /></label>
          <label><span>Revision label</span><input name="revision_label" defaultValue={detail?.revisionLabel ?? ""} /></label>
          <label><span>Status</span><input name="status" defaultValue={detail?.status ?? ""} /></label>
          <label><span>Scope review</span>
            <select name="scope_review_status" defaultValue={detail?.scopeReviewStatus ?? "In Review"}>
              <Opts items={["In Review", "Ready for Sign-off", "Superseded", "Baseline"]} />
            </select>
          </label>
          <label><span>Subtotal</span><input name="subtotal" defaultValue={detail?.subtotal ?? ""} /></label>
          <label><span>Profit / O&amp;P</span><input name="profit" defaultValue={detail?.profit ?? ""} /></label>
          <label><span>Additional General Conditions</span><input name="additional_general_conditions" defaultValue={detail?.additionalGeneralConditions ?? ""} /></label>
          <label><span>Total</span><input name="total" defaultValue={detail?.total ?? ""} /></label>
          <label className="span-2"><span>Notes</span><textarea name="notes" defaultValue={detail?.notes ?? ""} /></label>
          <div><button className="primary-button" type="submit">Save estimate header</button></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Costing grid</h2>
          <p className="muted">Each line is saved on its own. Classification, responsibility and review state drive the scope register.</p></div></div>
        {lines.length === 0 ? <p className="muted">No lines on this estimate yet. Add one below or load the estimate in Data Bridge.</p> : null}
        {lines.map((l) => (
          <form key={l.id} id={`line-${l.id}`} action={updateEstimateLine} className="table-wrap">
            <input type="hidden" name="id" value={l.id} />
            <input type="hidden" name="estimate_id" value={id} />
            <table>
              <thead><tr><th>Line</th><th>Item</th><th>Qty</th><th>UOM</th><th>Amount</th><th>Cost code</th><th>Class</th><th>Responsibility</th><th>Review</th><th>Owner exposure</th><th /></tr></thead>
              <tbody><tr>
                <td>{l.lineNo}</td>
                <td>{l.itemName ?? l.description}</td>
                <td><input name="quantity" defaultValue={l.quantity ?? ""} size={8} /></td>
                <td><input name="unit" defaultValue={l.unit ?? ""} size={6} /></td>
                <td><input name="amount" defaultValue={l.amount ?? ""} size={10} /></td>
                <td>
                  <select name="cost_code_id" defaultValue={l.costCodeId ?? ""}>
                    <NoneOpts items={lk.costCodes.map((c) => ({ id: c.id, label: `${c.code} · ${c.name}` }))} noneLabel="Unmapped" />
                  </select>
                </td>
                <td><select name="scope_classification" defaultValue={l.scopeClassification ?? "included"}><Opts items={CLASSES} /></select></td>
                <td><select name="responsibility" defaultValue={l.responsibility ?? "Tbd"}><Opts items={RESP} /></select></td>
                <td><select name="review_status" defaultValue={l.reviewStatus ?? "Unverified"}><Opts items={REVIEW} /></select></td>
                <td><input type="checkbox" name="has_owner_exposure" defaultChecked={l.hasOwnerExposure ?? false} /></td>
                <td><button className="small-button" type="submit">Save</button></td>
              </tr></tbody>
            </table>
          </form>
        ))}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Add line</h2></div></div>
        <form action={addEstimateLine} className="form-grid">
          <input type="hidden" name="estimate_id" value={id} />
          <label><span>Description</span><input name="description" required /></label>
          <label><span>Item name</span><input name="item_name" /></label>
          <label><span>Quantity</span><input name="quantity" /></label>
          <label><span>Unit</span><input name="unit" /></label>
          <label><span>Amount</span><input name="amount" placeholder="Leave blank if unpriced" /></label>
          <label><span>Classification</span><select name="scope_classification" defaultValue="included"><Opts items={CLASSES} /></select></label>
          <label><span>Responsibility</span><select name="responsibility" defaultValue="Tbd"><Opts items={RESP} /></select></label>
          <label><span>Review</span><select name="review_status" defaultValue="Unverified"><Opts items={REVIEW} /></select></label>
          <div><button className="primary-button" type="submit">Add line</button></div>
        </form>
        <p className="muted">Created {fmtDate(estimate.createdAt)}.</p>
      </section>
    </>
  );
}
