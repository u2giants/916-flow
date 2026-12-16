import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { buildLookups, fmtDate, fmtMoney, sumMoney } from "@/lib/queries/build";
import { Empty, NoneOpts, Opts, Pill } from "@/components/build/ui";
import {
  addBidScopeNote, inviteVendor, recordQuote, updateBidPackage, updateBidScopeNote, updateInvite, updateQuote,
} from "@/components/build/actions";

const PKG_STATUSES = ["Draft", "Requesting", "Bidding", "Review", "Awarded", "Closed", "Cancelled"];
const INVITE_STATUSES = ["Planned", "Invited", "Declined", "Responded"];
const QUOTE_STATUSES = ["Received", "Clarification", "Revised", "Shortlisted", "Recommended"];

/** Quote total: subtotal + tax + freight + installation + other. */
function quoteTotal(q: {
  subtotal: string | null; taxAmount: string | null; freightAmount: string | null;
  installationAmount: string | null; otherAmount: string | null;
}) {
  if (!q.subtotal) return null;
  return sumMoney([q.subtotal, q.taxAmount, q.freightAmount, q.installationAmount, q.otherAmount]);
}

export default async function BidPackagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await requireProject();
  const db = await getDb();
  const pid = p.id;
  const [pkg] = await db.select().from(schema.bidPackages)
    .where(and(eq(schema.bidPackages.id, id), eq(schema.bidPackages.projectId, pid))).limit(1);
  if (!pkg) notFound();

  const [lk, invites, quotes, notes, procurement] = await Promise.all([
    buildLookups(pid),
    db.select().from(schema.bidInvites).where(and(eq(schema.bidInvites.bidPackageId, id), eq(schema.bidInvites.projectId, pid))).orderBy(asc(schema.bidInvites.createdAt)),
    db.select().from(schema.bidQuotes).where(and(eq(schema.bidQuotes.bidPackageId, id), eq(schema.bidQuotes.projectId, pid))).orderBy(asc(schema.bidQuotes.createdAt)),
    db.select().from(schema.bidScopeNotes).where(and(eq(schema.bidScopeNotes.bidPackageId, id), eq(schema.bidScopeNotes.projectId, pid))).orderBy(asc(schema.bidScopeNotes.createdAt)),
    db.select().from(schema.procurementDetails).where(and(eq(schema.procurementDetails.bidPackageId, id), eq(schema.procurementDetails.projectId, pid))),
  ]);
  const vendorName = new Map(lk.vendors.map((v) => [v.id, v.name]));
  const vendorOpts = lk.vendors.map((v) => ({ id: v.id, label: v.name }));
  const budget = lk.budgetLines.find((b) => b.id === pkg.budgetLineId);
  const costCode = lk.costCodes.find((c) => c.id === pkg.costCodeId);
  const room = lk.rooms.find((r) => r.id === pkg.roomId);
  const comparison = quotes.map((q) => ({ q, total: quoteTotal(q) })).sort((a, b) => (a.total ?? Infinity) - (b.total ?? Infinity));

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">BID PACKAGE</p>
          <h1>{pkg.packageNo} · {pkg.title}</h1>
          <p className="muted">{costCode ? `${costCode.code} · ${costCode.name}` : "No cost code"} · {room ? room.name : "Project-wide"}</p>
        </div>
        <div>
          <Link className="small-button" href="/bids">← Bid register</Link>{" "}
          <Link className="small-button" href={`/bids/${id}/preview`}>Preview</Link>
        </div>
      </header>

      <section className="panel">
        <div className="panel-title"><div><h2>Package control</h2><p className="muted">Dates, status and award recommendation.</p></div></div>
        <form action={updateBidPackage} className="form-grid">
          <input type="hidden" name="id" value={id} />
          <label><span>Title</span><input name="title" defaultValue={pkg.title} required /></label>
          <label><span>Status</span><select name="status" defaultValue={pkg.status}><Opts items={PKG_STATUSES} /></select></label>
          <label><span>Bid due</span><input name="bid_due_date" type="date" defaultValue={pkg.bidDueDate ?? ""} /></label>
          <label><span>Target award</span><input name="target_award_date" type="date" defaultValue={pkg.targetAwardDate ?? ""} /></label>
          <label><span>Required on site</span><input name="required_on_site_date" type="date" defaultValue={pkg.requiredOnSiteDate ?? ""} /></label>
          <label><span>Awarded vendor</span><select name="awarded_vendor_id" defaultValue={pkg.awardedVendorId ?? ""}><NoneOpts items={vendorOpts} noneLabel="Not awarded" /></select></label>
          <label className="span-2"><span>Description</span><textarea name="description" defaultValue={pkg.description ?? ""} /></label>
          <label className="span-2"><span>Award recommendation</span><textarea name="award_recommendation" defaultValue={pkg.awardRecommendation ?? ""} /></label>
          <label className="span-2"><span>Notes</span><textarea name="notes" defaultValue={pkg.notes ?? ""} /></label>
          <div><button className="primary-button" type="submit">Save package</button></div>
        </form>
        <p className="muted">Budget source: {budget ? `${budget.description}` : "not linked"}.</p>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Vendor invitation list</h2>
          <p className="muted">Plan outreach here. Each invited vendor keeps its response status.</p></div></div>
        {invites.length === 0 ? <p className="muted">No vendors invited yet.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Vendor</th><th>Status</th><th>Response due</th><th>Notes</th><th /></tr></thead>
            <tbody>{invites.map((i) => (
              <tr key={i.id}>
                <td>{vendorName.get(i.vendorId) ?? "—"}</td>
                <td colSpan={1}>
                  <form action={updateInvite}>
                    <input type="hidden" name="id" value={i.id} />
                    <input type="hidden" name="package_id" value={id} />
                    <select name="status" defaultValue={i.status}><Opts items={INVITE_STATUSES} /></select>
                    <button className="small-button" type="submit">Save</button>
                  </form>
                </td>
                <td>{fmtDate(i.responseDueDate)}</td>
                <td>{i.notes ?? "—"}</td>
                <td />
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <form action={inviteVendor} className="form-grid">
          <input type="hidden" name="package_id" value={id} />
          <label><span>Vendor</span><select name="vendor_id" required><NoneOpts items={vendorOpts} noneLabel="Select vendor" /></select></label>
          <label><span>Status</span><select name="status" defaultValue="Planned"><Opts items={["Planned", "Invited"]} /></select></label>
          <label><span>Response due</span><input name="response_due_date" type="date" /></label>
          <label><span>Notes</span><input name="notes" /></label>
          <div><button className="primary-button" type="submit">Add vendor to bid list</button></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Apples-to-apples bid comparison</h2>
          <p className="muted">Total = subtotal + tax + freight + installation + other. Scope completeness is shown separately so the cheapest number does not automatically win.</p></div></div>
        {comparison.length === 0 ? <Empty>No quotes recorded yet.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Vendor</th><th>Revision</th><th>Status</th><th>Subtotal</th><th>Total</th><th>Lead time</th><th>Scope reconciled</th><th>Recommended</th></tr></thead>
            <tbody>{comparison.map(({ q, total }) => (
              <tr key={q.id}>
                <td>{vendorName.get(q.vendorId) ?? "—"}</td>
                <td>{q.revision}</td>
                <td>{q.status}</td>
                <td>{fmtMoney(q.subtotal)}</td>
                <td>{total === null ? "Unpriced" : fmtMoney(total)}</td>
                <td>{q.leadTimeDays ? `${q.leadTimeDays} d` : "—"}</td>
                <td>{q.scopeComplete ? <Pill tone="success">Yes</Pill> : <Pill tone="warning">No</Pill>}</td>
                <td>{q.recommended ? "Yes" : "No"}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        {quotes.map((q) => (
          <form key={q.id} action={updateQuote} className="form-grid">
            <input type="hidden" name="id" value={q.id} />
            <input type="hidden" name="package_id" value={id} />
            <strong className="span-2">{vendorName.get(q.vendorId) ?? "Vendor"} · revision {q.revision}</strong>
            <label><span>Status</span><select name="status" defaultValue={q.status}><Opts items={QUOTE_STATUSES} /></select></label>
            <label><input type="checkbox" name="scope_complete" defaultChecked={q.scopeComplete} /> Scope reconciled</label>
            <button className="small-button" type="submit">Save</button>
          </form>
        ))}
        <h3>Record vendor quote</h3>
        <p className="muted">Each submission becomes a new revision; previous pricing stays in history.</p>
        <form action={recordQuote} className="form-grid">
          <input type="hidden" name="package_id" value={id} />
          <label><span>Vendor</span><select name="vendor_id" required><NoneOpts items={vendorOpts} noneLabel="Select vendor" /></select></label>
          <label><span>Status</span><select name="status" defaultValue="Received"><Opts items={QUOTE_STATUSES} /></select></label>
          <label><span>Quote #</span><input name="quote_number" /></label>
          <label><span>Quote date</span><input name="quote_date" type="date" /></label>
          <label><span>Valid until</span><input name="valid_until" type="date" /></label>
          <label><span>Lead time days</span><input name="lead_time_days" type="number" /></label>
          <label><span>Subtotal</span><input name="subtotal" /></label>
          <label><span>Tax</span><input name="tax_amount" /></label>
          <label><span>Freight</span><input name="freight_amount" /></label>
          <label><span>Installation</span><input name="installation_amount" /></label>
          <label><span>Other</span><input name="other_amount" /></label>
          <label><span>Deposit</span><input name="deposit_amount" /></label>
          <label><span>Payment terms</span><input name="payment_terms" /></label>
          <label><input type="checkbox" name="scope_complete" /> Scope reconciled</label>
          <label><input type="checkbox" name="recommended" /> Recommended</label>
          <label className="span-2"><span>Recommendation reason</span><input name="recommendation_reason" /></label>
          <label className="span-2"><span>Notes</span><textarea name="notes" /></label>
          <div><button className="primary-button" type="submit">Record quote revision</button></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Scope inclusions, exclusions &amp; clarifications</h2>
          <p className="muted">Commercial totals are not comparable until scope differences are visible.</p></div></div>
        {notes.length === 0 ? <p className="muted">No scope notes yet.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Vendor / Bid</th><th>Type</th><th>Description</th><th>Impact</th><th>Status</th></tr></thead>
            <tbody>{notes.map((n) => (
              <tr key={n.id}>
                <td>{n.vendorId ? vendorName.get(n.vendorId) ?? "—" : "Package"}</td>
                <td>{n.noteType}</td><td>{n.description}</td><td>{n.impact ?? "—"}</td>
                <td>
                  <form action={updateBidScopeNote}>
                    <input type="hidden" name="id" value={n.id} />
                    <input type="hidden" name="package_id" value={id} />
                    <select name="status" defaultValue={n.status}><Opts items={["Open", "Resolved", "Accepted"]} /></select>
                    <button className="small-button" type="submit">Save</button>
                  </form>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <form action={addBidScopeNote} className="form-grid">
          <input type="hidden" name="package_id" value={id} />
          <label><span>Vendor</span><select name="vendor_id"><NoneOpts items={vendorOpts} noneLabel="Package-wide" /></select></label>
          <label><span>Type</span><select name="note_type"><Opts items={["Inclusion", "Exclusion", "Clarification", "Allowance", "Alternate"]} /></select></label>
          <label><span>Impact</span><input name="impact" placeholder="Cost or schedule effect" /></label>
          <label className="span-2"><span>Description</span><textarea name="description" required /></label>
          <div><button className="primary-button" type="submit">Add scope note</button></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Finish / selection scope</h2><p className="muted">Procurement items already linked into this package.</p></div></div>
        {procurement.length === 0 ? <p className="muted">No items linked yet.</p> : (
          <ul>{procurement.map((d) => <li key={d.id}>Linked procurement item</li>)}</ul>
        )}
      </section>
    </>
  );
}
