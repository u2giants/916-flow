import Link from "next/link";
import { and, asc, eq, ilike, or } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { buildLookups, fmtDate } from "@/lib/queries/build";
import { Empty, NoneOpts, Opts } from "@/components/build/ui";
import { addBidPackage } from "@/components/build/actions";

const PKG_STATUSES = ["Draft", "Requesting", "Bidding", "Review", "Awarded", "Closed", "Cancelled"];

export default async function BidsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const p = await requireProject();
  const sp = await searchParams;
  const db = await getDb();
  const pid = p.id;
  const q = (sp.q ?? "").trim();
  const conds = [eq(schema.bidPackages.projectId, pid)];
  if (sp.status) conds.push(eq(schema.bidPackages.status, sp.status));
  if (q) conds.push(or(ilike(schema.bidPackages.title, `%${q}%`), ilike(schema.bidPackages.notes, `%${q}%`),
    ilike(schema.bidPackages.description, `%${q}%`))!);

  const [lk, packages, invites, quotes] = await Promise.all([
    buildLookups(pid),
    db.select().from(schema.bidPackages).where(and(...conds)).orderBy(asc(schema.bidPackages.packageNo)),
    db.select().from(schema.bidInvites).where(eq(schema.bidInvites.projectId, pid)),
    db.select().from(schema.bidQuotes).where(eq(schema.bidQuotes.projectId, pid)),
  ]);
  const vendorName = new Map(lk.vendors.map((v) => [v.id, v.name]));

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">BID MANAGEMENT</p>
          <h1>Bid Packages &amp; Quote Comparison</h1>
          <p className="muted">Source packages, vendor invitations, quote revisions, scope checks, commercial comparison and award history.</p>
        </div>
        <Link className="small-button" href="/vendors">Vendor directory</Link>
      </header>

      <section className="panel">
        <div className="panel-title"><div><h2>Sourcing register</h2>
          <p className="muted">Owner-side packages can exist before vendors or pricing are known.</p></div></div>
        <form method="get" className="form-grid">
          <label><span>Search</span><input name="q" defaultValue={q} placeholder="Search package, vendor, budget, notes or date" /></label>
          <label><span>Status</span>
            <select name="status" defaultValue={sp.status ?? ""}><option value="">All statuses</option><Opts items={PKG_STATUSES} /></select>
          </label>
          <div><button className="small-button" type="submit">Apply</button> <Link className="small-button" href="/bids">Reset</Link></div>
        </form>
        {packages.length === 0 ? <Empty>No bid packages yet. Create one below.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Package</th><th>Status</th><th>Budget Source</th><th>Invited</th><th>Bids</th><th>Award</th><th>Due / Required</th></tr></thead>
            <tbody>{packages.map((b) => {
              const bl = lk.budgetLines.find((x) => x.id === b.budgetLineId);
              return (
                <tr key={b.id}>
                  <td><Link href={`/bids/${b.id}`}>{b.packageNo} · {b.title}</Link></td>
                  <td>{b.status}</td>
                  <td>{bl?.description ?? "—"}</td>
                  <td>{invites.filter((i) => i.bidPackageId === b.id).length}</td>
                  <td>{quotes.filter((q2) => q2.bidPackageId === b.id).length}</td>
                  <td>{b.awardedVendorId ? vendorName.get(b.awardedVendorId) ?? "—" : "—"}</td>
                  <td>{fmtDate(b.bidDueDate)} / {fmtDate(b.requiredOnSiteDate)}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Add bid package</h2>
          <p className="muted">Create a sourcing package and optionally link it to the owner budget, cost code or room.</p></div></div>
        <form action={addBidPackage} className="form-grid">
          <label><span>Package #</span><input name="package_no" placeholder="Assigned automatically if blank" /></label>
          <label><span>Title</span><input name="title" required /></label>
          <label><span>Status</span><select name="status" defaultValue="Draft"><Opts items={PKG_STATUSES} /></select></label>
          <label><span>Budget line</span>
            <select name="budget_line_id"><NoneOpts items={lk.budgetLines.map((b) => ({ id: b.id, label: b.description }))} noneLabel="None" /></select>
          </label>
          <label><span>Cost code</span>
            <select name="cost_code_id"><NoneOpts items={lk.costCodes.map((c) => ({ id: c.id, label: `${c.code} · ${c.name}` }))} noneLabel="None" /></select>
          </label>
          <label><span>Room</span>
            <select name="room_id"><NoneOpts items={lk.rooms.map((r) => ({ id: r.id, label: r.name }))} noneLabel="Project-wide" /></select>
          </label>
          <label><span>Bid due</span><input name="bid_due_date" type="date" /></label>
          <label><span>Target award</span><input name="target_award_date" type="date" /></label>
          <label><span>Required on site</span><input name="required_on_site_date" type="date" /></label>
          <label className="span-2"><span>Description</span><textarea name="description" /></label>
          <label className="span-2"><span>Notes</span><textarea name="notes" /></label>
          <div><button className="primary-button" type="submit">Add bid package</button></div>
        </form>
      </section>
    </>
  );
}
