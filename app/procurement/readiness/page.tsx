import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { fmtDate, fmtMoney } from "@/lib/queries/build";
import { Empty, Opts, Pill } from "@/components/build/ui";

const STAGES = ["Ready to release", "Missing vendor", "Missing price", "Missing budget link", "Missing schedule link", "Missing dates"];

export default async function ReadinessPage({ searchParams }: { searchParams: Promise<{ stage?: string; q?: string }> }) {
  const p = await requireProject();
  const sp = await searchParams;
  const db = await getDb();
  const pid = p.id;
  const [items, details, links] = await Promise.all([
    db.select().from(schema.procurementItems).where(eq(schema.procurementItems.projectId, pid)).orderBy(asc(schema.procurementItems.itemName)),
    db.select().from(schema.procurementDetails).where(eq(schema.procurementDetails.projectId, pid)),
    db.select().from(schema.procurementTaskLinks).where(eq(schema.procurementTaskLinks.projectId, pid)),
  ]);
  const detailBy = new Map(details.map((d) => [d.procurementItemId, d]));
  const linked = new Set(links.map((l) => l.procurementItemId));
  const q = (sp.q ?? "").trim().toLowerCase();

  const rows = items.map((i) => {
    const missing: string[] = [];
    if (!i.vendorId) missing.push("Missing vendor");
    if (!i.quotedAmount && !detailBy.get(i.id)?.approvedPrice) missing.push("Missing price");
    if (!detailBy.get(i.id)?.budgetLineId) missing.push("Missing budget link");
    if (!linked.has(i.id)) missing.push("Missing schedule link");
    if (!i.requiredOnSiteDate || !i.leadTimeDays) missing.push("Missing dates");
    return { item: i, missing, stage: missing.length ? missing[0] : "Ready to release" };
  });
  const visible = rows.filter((r) => (!sp.stage || r.stage === sp.stage) && (!q || r.item.itemName.toLowerCase().includes(q)));

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">DESIGN → PROCUREMENT READINESS</p>
          <h1>Release the right thing, not just something that looks finished.</h1>
          <p className="muted">An item is ready to release only when vendor, price, budget link, schedule link and dates are all in place.</p>
        </div>
        <Link className="small-button" href="/procurement">Procurement register</Link>
      </header>
      <nav className="workspace-tabs" aria-label="Procurement views">
        <Link className="workspace-tab" href="/procurement">Register</Link>
        <Link className="workspace-tab active" aria-current="page" href="/procurement/readiness">Purchase Readiness</Link>
        <Link className="workspace-tab" href="/schedule/links">Schedule links</Link>
      </nav>

      <section className="panel">
        <form method="get" className="form-grid">
          <label><span>Readiness</span>
            <select name="stage" defaultValue={sp.stage ?? ""}><option value="">All states</option><Opts items={STAGES} /></select>
          </label>
          <label><span>Search</span><input name="q" defaultValue={sp.q ?? ""} placeholder="Item name" /></label>
          <div><button className="small-button" type="submit">Apply</button> <Link className="small-button" href="/procurement/readiness">Reset</Link></div>
        </form>
        {visible.length === 0 ? <Empty>No procurement items match. Add items on the Procurement page.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Item</th><th>Required on site</th><th>Lead</th><th>Price</th><th>Readiness</th></tr></thead>
            <tbody>{visible.map((r) => (
              <tr key={r.item.id}>
                <td>{r.item.itemName}</td>
                <td>{fmtDate(r.item.requiredOnSiteDate)}</td>
                <td>{r.item.leadTimeDays ? `${r.item.leadTimeDays} d` : "—"}</td>
                <td>{fmtMoney(r.item.quotedAmount)}</td>
                <td>
                  {r.missing.length === 0 ? <Pill tone="success">Ready to release</Pill> : r.missing.map((m) => <Pill key={m} tone="warning">{m}</Pill>)}
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <p className="muted">Vendor, quote or approved price, and budget link stay visible as buy prerequisites on the Procurement page.</p>
      </section>
    </>
  );
}
