import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { buildLookups, fmtMoney, sumMoney } from "@/lib/queries/build";
import { Empty, NoneOpts, Opts, Pill } from "@/components/build/ui";
import { addScopeCheck, updateScopeCheck } from "@/components/build/actions";

const EXCLUDED_CLASSES = ["excluded", "allowance", "alternate", "clarification", "budget", "provisional"];
const CHECK_STATUSES = ["Not Reviewed", "Covered", "Not Found", "Excluded", "Clarification Required", "Owner Direct", "Not Applicable", "Resolved"];
const RESPONSIBILITIES = ["Gc", "Owner", "Architect", "Designer", "Vendor", "Shared", "Tbd"];

export default async function ScopePage() {
  const p = await requireProject();
  const db = await getDb();
  const pid = p.id;
  const [lk, estimates, details, lines, checks] = await Promise.all([
    buildLookups(pid),
    db.select().from(schema.estimates).where(eq(schema.estimates.projectId, pid)).orderBy(desc(schema.estimates.createdAt)),
    db.select().from(schema.estimateDetails).where(eq(schema.estimateDetails.projectId, pid)),
    db.select().from(schema.estimateLines).where(eq(schema.estimateLines.projectId, pid)).orderBy(asc(schema.estimateLines.lineNo)),
    db.select().from(schema.scopeChecks).where(eq(schema.scopeChecks.projectId, pid)).orderBy(desc(schema.scopeChecks.createdAt)),
  ]);
  const detailByEstimate = new Map(details.map((d) => [d.estimateId, d]));
  const vendorName = new Map(lk.vendors.map((v) => [v.id, v.name]));
  const costCode = new Map(lk.costCodes.map((c) => [c.id, `${c.code} · ${c.name}`]));
  const included = lines.filter((l) => !EXCLUDED_CLASSES.includes(l.scopeClassification ?? ""));
  const excluded = lines.filter((l) => EXCLUDED_CLASSES.includes(l.scopeClassification ?? ""));
  const current = estimates[0];

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">CONTRACTOR BASELINE</p>
          <h1>GC Estimate &amp; Scope Reconciliation</h1>
          <p className="muted">Normalize what the GC priced, expose what is excluded or provisional, and resolve scope gaps before the owner budget is built.</p>
        </div>
        {current ? <Link className="small-button" href={`/scope/estimates/${current.id}`}>Open current estimate</Link> : null}
      </header>

      <section className="panel">
        <div className="panel-title"><div><h2>Estimate header / version register</h2>
          <p className="muted">Each proposal revision remains separate so changes are auditable rather than overwritten.</p></div></div>
        {estimates.length === 0 ? (
          <Empty>No estimates yet. Load the contractor estimate in <Link href="/data">Data Bridge</Link>.</Empty>
        ) : (
          <div className="table-wrap"><table>
            <thead><tr><th>Revision</th><th>Estimate</th><th>Vendor</th><th>Issued</th><th>Lines</th><th>Line Sum</th><th>Proposal Total</th><th>Reconciliation</th><th>Status</th></tr></thead>
            <tbody>{estimates.map((e) => {
              const el = lines.filter((l) => l.estimateId === e.id);
              const lineSum = sumMoney(el.map((l) => l.amount));
              const d = detailByEstimate.get(e.id);
              const diff = d?.total ? Number(d.total) - lineSum : null;
              return (
                <tr key={e.id}>
                  <td>{d?.revisionLabel ?? e.revision ?? "—"}</td>
                  <td><Link href={`/scope/estimates/${e.id}`}>{d?.estimateNumber ?? e.name}</Link></td>
                  <td>{e.vendorId ? vendorName.get(e.vendorId) ?? "—" : "—"}</td>
                  <td>{d?.issueDate ?? e.estimateDate ?? "—"}</td>
                  <td>{el.length}</td>
                  <td>{fmtMoney(lineSum)}</td>
                  <td>{fmtMoney(d?.total)}</td>
                  <td>{diff === null ? "Not reconciled" : diff === 0 ? "Matches" : `${fmtMoney(diff)} variance`}</td>
                  <td>{d?.scopeReviewStatus ?? e.status ?? "—"}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Included scope register</h2>
          <p className="muted">GC proposal lines classified as included. Provisional allowance lines are kept separate.</p></div></div>
        {included.length === 0 ? <Empty>No included lines yet.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Line</th><th>Cost Code</th><th>Scope</th><th>Responsibility</th><th>Review</th><th>Amount</th></tr></thead>
            <tbody>{included.map((l) => (
              <tr key={l.id}>
                <td>{l.lineNo}</td>
                <td>{l.costCodeId ? costCode.get(l.costCodeId) ?? "—" : "Unmapped"}</td>
                <td><Link href={`/scope/estimates/${l.estimateId}#line-${l.id}`}>{l.itemName ?? l.description}</Link></td>
                <td>{l.responsibility ?? "—"}</td>
                <td>{l.reviewStatus ?? "—"}</td>
                <td>{fmtMoney(l.amount)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Exclusions, allowances, alternates &amp; clarifications</h2>
          <p className="muted">Commercial totals are not comparable until scope differences are visible.</p></div></div>
        {excluded.length === 0 ? <Empty>No excluded or provisional lines.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Line</th><th>Type</th><th>Description</th><th>Amount</th></tr></thead>
            <tbody>{excluded.map((l) => (
              <tr key={l.id}><td>{l.lineNo}</td><td>{l.scopeClassification}</td><td>{l.description}</td><td>{fmtMoney(l.amount)}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Scope-gap detection checklist</h2>
          <p className="muted">Owner-control checks. Each one is resolved by the owner, not by the proposal alone.</p></div></div>
        {checks.length === 0 ? <Empty>No scope checks yet. Add one below.</Empty> : checks.map((c) => (
          <form key={c.id} action={updateScopeCheck} className="panel">
            <input type="hidden" name="id" value={c.id} />
            <div className="panel-title">
              <div><strong>{c.title}</strong> <Pill>{c.priority}</Pill>{c.closedAt ? <Pill tone="success">Closed</Pill> : null}
                {c.description ? <p className="muted">{c.description}</p> : null}</div>
            </div>
            <div className="form-grid">
              <label><span>Status</span><select name="status" defaultValue={c.status}><Opts items={CHECK_STATUSES} /></select></label>
              <label><span>Priority</span><select name="priority" defaultValue={c.priority}><Opts items={["Low", "Medium", "High", "Critical"]} /></select></label>
              <label><span>Responsibility</span><select name="responsibility" defaultValue={c.responsibility}><Opts items={RESPONSIBILITIES} /></select></label>
              <label><span>Resolution / owner-control note</span><textarea name="notes" defaultValue={c.notes ?? ""} /></label>
            </div>
            <button className="small-button" type="submit">Save</button>
          </form>
        ))}
        <h3>Add a project-specific scope check</h3>
        <form action={addScopeCheck} className="form-grid">
          <label><span>Category</span><input name="category" placeholder="Category" /></label>
          <label><span>Check title</span><input name="title" required placeholder="Check title" /></label>
          <label><span>Cost code</span><select name="cost_code_id"><NoneOpts items={lk.costCodes.map((c) => ({ id: c.id, label: `${c.code} · ${c.name}` }))} noneLabel="No cost code" /></select></label>
          <label><span>Estimate</span><select name="estimate_id"><NoneOpts items={estimates.map((e) => ({ id: e.id, label: e.name }))} noneLabel="Not tied to an estimate" /></select></label>
          <label><span>Description</span><textarea name="description" placeholder="What must be confirmed?" /></label>
          <label><span>Notes</span><textarea name="notes" placeholder="Notes" /></label>
          <div><button className="primary-button" type="submit">Add scope check</button></div>
        </form>
      </section>
    </>
  );
}

