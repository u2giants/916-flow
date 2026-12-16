import Link from "next/link";
import { and, asc, eq, ilike, or } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { buildLookups, fmtDate, fmtMoney } from "@/lib/queries/build";
import { Empty, NoneOpts, Opts, Pill } from "@/components/build/ui";
import { addProcurementItem, updateProcurementItem } from "@/components/build/actions";

const STATUSES = ["Need Identified", "Selection Required", "Pricing Requested", "Quote Received", "Under Review",
  "Approved", "PO Issued", "Deposit Paid", "In Production", "Shipped", "Delivered", "Installed", "Cancelled"];

export default async function ProcurementPage({ searchParams }: {
  searchParams: Promise<{ procurement_q?: string; risk?: string; control?: string }>;
}) {
  const p = await requireProject();
  const sp = await searchParams;
  const db = await getDb();
  const pid = p.id;
  const q = (sp.procurement_q ?? "").trim();
  const conds = [eq(schema.procurementItems.projectId, pid)];
  if (q) conds.push(or(ilike(schema.procurementItems.itemName, `%${q}%`), ilike(schema.procurementItems.poNumber, `%${q}%`),
    ilike(schema.procurementItems.trackingNumber, `%${q}%`))!);

  const [lk, items, details, taskLinks] = await Promise.all([
    buildLookups(pid),
    db.select().from(schema.procurementItems).where(and(...conds)).orderBy(asc(schema.procurementItems.requiredOnSiteDate), asc(schema.procurementItems.itemName)),
    db.select().from(schema.procurementDetails).where(eq(schema.procurementDetails.projectId, pid)),
    db.select().from(schema.procurementTaskLinks).where(eq(schema.procurementTaskLinks.projectId, pid)),
  ]);
  const detailBy = new Map(details.map((d) => [d.procurementItemId, d]));
  const linked = new Set(taskLinks.map((l) => l.procurementItemId));
  const vendorName = new Map(lk.vendors.map((v) => [v.id, v.name]));
  const budgetName = new Map(lk.budgetLines.map((b) => [b.id, b.description]));

  const riskOf = (i: (typeof items)[number]) => {
    if (i.requiredOnSiteDate && i.expectedDeliveryDate && i.expectedDeliveryDate > i.requiredOnSiteDate) return "Red";
    if (!linked.has(i.id)) return "Yellow";
    return "Green";
  };
  const visible = items.filter((i) => {
    const det = detailBy.get(i.id);
    if (sp.risk && riskOf(i) !== sp.risk) return false;
    if (sp.control === "gap" && det?.budgetLineId) return false;
    if (sp.control === "schedule" && linked.has(i.id)) return false;
    return true;
  });
  const budgetOpts = lk.budgetLines.map((b) => ({ id: b.id, label: `${b.description}${b.originalBudget ? ` · ${fmtMoney(b.originalBudget)}` : ""}` }));
  const vendorOpts = lk.vendors.map((v) => ({ id: v.id, label: v.name }));
  const roomOpts = lk.rooms.map((r) => ({ id: r.id, label: r.name }));

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">PROCUREMENT CONTROL</p>
          <h1>Procurement, Purchase Orders &amp; Deliveries</h1>
          <p className="muted">One control chain from purchasing through the owner budget, schedule dependency, receiving and installation readiness.</p>
        </div>
        <Link className="small-button" href="/procurement/readiness">Purchase Readiness</Link>
      </header>

      <section className="panel">
        <div className="panel-title"><div><h2>Integrated procurement register</h2>
          <p className="muted">Financial state comes from the PO and budget link; schedule state comes from confirmed material-to-activity dependencies.</p></div>
          <Link className="small-button" href="/schedule/links">Manage schedule dependencies</Link></div>
        <form method="get" className="form-grid">
          <label><span>Search</span><input name="procurement_q" defaultValue={q} placeholder="Item, PO, tracking" /></label>
          <label><span>Risk</span><select name="risk" defaultValue={sp.risk ?? ""}><option value="">All risk levels</option><Opts items={["Red", "Yellow", "Green"]} /></select></label>
          <label><span>Control</span>
            <select name="control" defaultValue={sp.control ?? ""}>
              <option value="">All control states</option>
              <option value="gap">Budget link gaps</option>
              <option value="schedule">Missing schedule link</option>
            </select>
          </label>
          <div><button className="small-button" type="submit">Apply</button> <Link className="small-button" href="/procurement">Reset</Link></div>
        </form>
        {visible.length === 0 ? <Empty>No procurement items yet. Add one below, or release finish selections from Purchase Readiness.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Item</th><th>Status</th><th>Vendor</th><th>PO / Commitment</th><th>Budget</th><th>Delivery</th><th>Risk</th><th>Schedule</th></tr></thead>
            <tbody>{visible.map((i) => {
              const det = detailBy.get(i.id);
              const risk = riskOf(i);
              return (
                <tr key={i.id}>
                  <td>{i.itemName}</td>
                  <td>{i.status ?? "—"}</td>
                  <td>{i.vendorId ? vendorName.get(i.vendorId) ?? "—" : "TBD"}</td>
                  <td>{i.poNumber ?? "—"} · {fmtMoney(i.orderedAmount)}</td>
                  <td>{det?.budgetLineId ? budgetName.get(det.budgetLineId) ?? "—" : <Pill tone="warning">No budget link</Pill>}</td>
                  <td>{fmtDate(i.expectedDeliveryDate)}</td>
                  <td><Pill tone={risk === "Red" ? "danger" : risk === "Yellow" ? "warning" : "success"}>{risk}</Pill></td>
                  <td>{linked.has(i.id) ? "Linked" : "Missing link"}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </section>

      {visible.map((i) => {
        const det = detailBy.get(i.id);
        return (
          <section className="panel" key={`edit-${i.id}`}>
            <form action={updateProcurementItem} className="form-grid">
              <input type="hidden" name="id" value={i.id} />
              <strong className="span-2">{i.itemName}</strong>
              <label><span>Status</span><select name="status" defaultValue={i.status ?? "Need Identified"}><Opts items={STATUSES} /></select></label>
              <label><span>Vendor</span><select name="vendor_id" defaultValue={i.vendorId ?? ""}><NoneOpts items={vendorOpts} noneLabel="TBD" /></select></label>
              <label><span>Budget line</span><select name="budget_line_id" defaultValue={det?.budgetLineId ?? ""}><NoneOpts items={budgetOpts} noneLabel="No budget link" /></select></label>
              <label><span>PO number</span><input name="po_number" defaultValue={i.poNumber ?? ""} /></label>
              <label><span>Quoted amount</span><input name="quoted_amount" defaultValue={i.quotedAmount ?? ""} /></label>
              <label><span>Ordered amount</span><input name="ordered_amount" defaultValue={i.orderedAmount ?? ""} /></label>
              <label><span>Expected delivery</span><input name="expected_delivery_date" type="date" defaultValue={i.expectedDeliveryDate ?? ""} /></label>
              <label><span>Tracking</span><input name="tracking_number" defaultValue={i.trackingNumber ?? ""} /></label>
              <label><input type="checkbox" name="install_ready" defaultChecked={i.installReady ?? false} /> Install ready</label>
              <button className="small-button" type="submit">Save</button>
            </form>
          </section>
        );
      })}

      <section className="panel">
        <div className="panel-title"><div><h2>Add exception / manual procurement item</h2>
          <p className="muted">Use for a real order that does not originate in the room finish matrix. A budget link and vendor are needed before a PO can be issued.</p></div></div>
        <form action={addProcurementItem} className="form-grid">
          <label><span>Item name</span><input name="item_name" required /></label>
          <label><span>Status</span><select name="status" defaultValue="Need Identified"><Opts items={STATUSES} /></select></label>
          <label><span>Vendor</span><select name="vendor_id"><NoneOpts items={vendorOpts} noneLabel="TBD" /></select></label>
          <label><span>Room</span><select name="room_id"><NoneOpts items={roomOpts} noneLabel="Project-wide" /></select></label>
          <label><span>Budget line</span><select name="budget_line_id"><NoneOpts items={budgetOpts} noneLabel="No budget link" /></select></label>
          <label><span>Lead time days</span><input name="lead_time_days" type="number" /></label>
          <label><span>Required on site</span><input name="required_on_site_date" type="date" /></label>
          <label><span>Expected ship</span><input name="expected_ship_date" type="date" /></label>
          <label><span>Expected delivery</span><input name="expected_delivery_date" type="date" /></label>
          <label><span>Delivery address</span><input name="delivery_address" /></label>
          <label className="span-2"><span>Notes</span><textarea name="notes" /></label>
          <div><button className="primary-button" type="submit">Add manual procurement item</button></div>
        </form>
      </section>
    </>
  );
}
