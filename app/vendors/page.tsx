import Link from "next/link";
import { and, asc, eq, ilike, or } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { fmtDate } from "@/lib/queries/build";
import { Empty, Opts, Pill } from "@/components/build/ui";
import { addVendor, updateVendor } from "@/components/build/actions";

const PREFS = ["Preferred", "Neutral", "Do not use"];
const COMPLIANCE = ["Unknown", "Pending", "Compliant", "Expired", "Waived"];

export default async function VendorsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const p = await requireProject();
  const sp = await searchParams;
  const db = await getDb();
  const pid = p.id;
  const q = (sp.q ?? "").trim();
  const conds = [eq(schema.vendors.projectId, pid)];
  if (q) conds.push(or(ilike(schema.vendors.name, `%${q}%`), ilike(schema.vendors.trade, `%${q}%`), ilike(schema.vendors.contactName, `%${q}%`))!);

  const [vendors, profiles, quotes, invites] = await Promise.all([
    db.select().from(schema.vendors).where(and(...conds)).orderBy(asc(schema.vendors.name)),
    db.select().from(schema.vendorProfiles).where(eq(schema.vendorProfiles.projectId, pid)),
    db.select().from(schema.bidQuotes).where(eq(schema.bidQuotes.projectId, pid)),
    db.select().from(schema.bidInvites).where(eq(schema.bidInvites.projectId, pid)),
  ]);
  const profileBy = new Map(profiles.map((x) => [x.vendorId, x]));
  const visible = vendors.filter((v) => !sp.status || (profileBy.get(v.id)?.preferredStatus ?? "Neutral") === sp.status);

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">VENDOR SOURCING</p>
          <h1>Vendor &amp; Company Directory</h1>
          <p className="muted">Contacts, trades, compliance, payment terms, performance history and preferred or do-not-use controls.</p>
        </div>
        <Link className="small-button" href="/bids">Bid packages →</Link>
      </header>

      <section className="panel">
        <div className="panel-title"><div><h2>Directory</h2>
          <p className="muted">Only real companies belong here. Bid packages can exist before vendors are sourced.</p></div></div>
        <form method="get" className="form-grid">
          <label><span>Search</span><input name="q" defaultValue={q} placeholder="Search company, trade, contact" /></label>
          <label><span>Preference</span>
            <select name="status" defaultValue={sp.status ?? ""}><option value="">All preferences</option><Opts items={PREFS} /></select>
          </label>
          <div><button className="small-button" type="submit">Apply</button> <Link className="small-button" href="/vendors">Reset</Link></div>
        </form>
        {visible.length === 0 ? <Empty>No vendors yet. Add one below, or load the vendor list in Data Bridge.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Company</th><th>Type / Trade</th><th>Primary Contact</th><th>Compliance</th><th>Preference</th><th>Quotes</th><th>Invites</th></tr></thead>
            <tbody>{visible.map((v) => {
              const pr = profileBy.get(v.id);
              return (
                <tr key={v.id}>
                  <td>{v.name}</td>
                  <td>{[v.vendorType, v.trade].filter(Boolean).join(" · ") || "—"}</td>
                  <td>{[v.contactName, v.phone, v.email].filter(Boolean).join(" · ") || "—"}</td>
                  <td>{pr?.complianceStatus ?? "Unknown"}</td>
                  <td><Pill tone={pr?.preferredStatus === "Do not use" ? "danger" : pr?.preferredStatus === "Preferred" ? "success" : undefined}>{pr?.preferredStatus ?? "Neutral"}</Pill></td>
                  <td>{quotes.filter((q2) => q2.vendorId === v.id).length}</td>
                  <td>{invites.filter((i) => i.vendorId === v.id).length}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </section>

      {visible.map((v) => {
        const pr = profileBy.get(v.id);
        return (
          <section className="panel" key={`edit-${v.id}`}>
            <details>
              <summary>Edit {v.name} · added {fmtDate(v.createdAt)}</summary>
              <form action={updateVendor} className="form-grid">
                <input type="hidden" name="id" value={v.id} />
                <label><span>Company</span><input name="company_name" defaultValue={v.name} required /></label>
                <label><span>Vendor type</span><input name="vendor_type" defaultValue={v.vendorType ?? ""} /></label>
                <label><span>Trade</span><input name="trade" defaultValue={v.trade ?? ""} /></label>
                <label><span>Primary contact</span><input name="contact_name" defaultValue={v.contactName ?? ""} /></label>
                <label><span>Email</span><input name="email" type="email" defaultValue={v.email ?? ""} /></label>
                <label><span>Phone</span><input name="phone" defaultValue={v.phone ?? ""} /></label>
                <label><span>Website</span><input name="website" defaultValue={v.website ?? ""} /></label>
                <label><span>Payment terms</span><input name="payment_terms" defaultValue={pr?.paymentTerms ?? ""} /></label>
                <label><span>Preference</span><select name="preferred_status" defaultValue={pr?.preferredStatus ?? "Neutral"}><Opts items={PREFS} /></select></label>
                <label><span>Compliance</span><select name="compliance_status" defaultValue={pr?.complianceStatus ?? "Unknown"}><Opts items={COMPLIANCE} /></select></label>
                <label><span>Address</span><input name="address" defaultValue={v.address ?? ""} /></label>
                <label className="span-2"><span>Notes</span><textarea name="notes" defaultValue={v.notes ?? ""} /></label>
                <div><button className="primary-button" type="submit">Save vendor</button></div>
              </form>
            </details>
          </section>
        );
      })}

      <section className="panel">
        <div className="panel-title"><div><h2>Add vendor</h2>
          <p className="muted">Create the company record first; detailed contacts and trade tags can be refined above.</p></div></div>
        <form action={addVendor} className="form-grid">
          <label><span>Company</span><input name="company_name" required /></label>
          <label><span>Vendor type</span><input name="vendor_type" placeholder="supplier, subcontractor, consultant" /></label>
          <label><span>Trade</span><input name="trade" placeholder="Cabinetry, Plumbing" /></label>
          <label><span>Primary contact</span><input name="contact_name" /></label>
          <label><span>Email</span><input name="email" type="email" /></label>
          <label><span>Phone</span><input name="phone" /></label>
          <label><span>Website</span><input name="website" /></label>
          <label><span>Payment terms</span><input name="payment_terms" placeholder="50% deposit / balance" /></label>
          <label><span>Preference</span><select name="preferred_status"><Opts items={PREFS} /></select></label>
          <label><span>Compliance</span><select name="compliance_status"><Opts items={COMPLIANCE} /></select></label>
          <label><span>Address</span><input name="address" /></label>
          <label className="span-2"><span>Notes</span><textarea name="notes" /></label>
          <div><button className="primary-button" type="submit">Add vendor</button></div>
        </form>
      </section>
    </>
  );
}
