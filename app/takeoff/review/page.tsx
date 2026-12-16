import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { buildLookups, fmtDate, fmtMoney } from "@/lib/queries/build";
import { Empty, NoneOpts, Opts } from "@/components/build/ui";
import { saveTakeoffCalc } from "@/components/build/actions";

export default async function TakeoffReviewPage() {
  const p = await requireProject();
  const db = await getDb();
  const [lk, calcs] = await Promise.all([
    buildLookups(p.id),
    db.select().from(schema.takeoffCalcs).where(eq(schema.takeoffCalcs.projectId, p.id)).orderBy(desc(schema.takeoffCalcs.createdAt)),
  ]);
  const estimateName = new Map(lk.estimates.map((e) => [e.id, e.name]));
  const handoffs = calcs.filter((c) => c.handedOffAt);

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">TAKEOFF → ESTIMATE</p>
          <h1>Review quantities. Build the estimate.</h1>
          <p className="muted">Convert verified measurements into drywall materials and saved estimate lines.</p>
        </div>
        <Link className="small-button" href="/takeoff">Drawing workspace</Link>
      </header>

      <section className="panel">
        <div className="panel-title"><div><h2>1 · Choose measurements</h2>
          <p className="muted">Enter the measured wall area in square feet, taken from the controlled drawing. Dimensions are in feet; sheet quantities round up.</p></div></div>
        <form action={saveTakeoffCalc} className="form-grid">
          <label><span>Estimate / item name</span><input name="name" required /></label>
          <label><span>Measured area (sq ft)</span><input name="measured_sqft" required /></label>
          <label><span>Wall sides</span><input name="wall_sides" type="number" min="1" defaultValue="1" /></label>
          <label><span>Board layers</span><input name="board_layers" type="number" min="1" defaultValue="1" /></label>
          <h3 className="span-2">2 · Calculate materials and costs</h3>
          <label><span>Sheet size</span>
            <select name="sheet_size" defaultValue="4x8"><Opts items={[{ value: "4x8", label: "4 × 8 ft" }, { value: "4x10", label: "4 × 10 ft" }, { value: "4x12", label: "4 × 12 ft" }]} /></select>
          </label>
          <label><span>Waste %</span><input name="waste_percent" type="number" step="0.1" defaultValue="10" /></label>
          <label><span>Screws per sq ft</span><input name="screws_per_sqft" type="number" step="0.01" placeholder="0 omits" /></label>
          <label><span>Compound gal / 100 sq ft</span><input name="compound_gal_per_100" type="number" step="0.01" placeholder="0 omits" /></label>
          <label><span>Price / sheet</span><input name="price_per_sheet" placeholder="Unpriced" /></label>
          <label><span>Price / screw</span><input name="price_per_screw" placeholder="Unpriced" /></label>
          <label><span>Price / gallon</span><input name="price_per_gallon" placeholder="Unpriced" /></label>
          <label><span>Labor / finishing sq ft</span><input name="labor_per_sqft" placeholder="Unpriced" /></label>
          <label><span>Hand off to estimate</span>
            <select name="estimate_id"><NoneOpts items={lk.estimates.map((e) => ({ id: e.id, label: e.name }))} noneLabel="Calculate only" /></select>
          </label>
          <div><button className="primary-button" type="submit">Save quantities</button></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Calculations</h2></div></div>
        {calcs.length === 0 ? <Empty>No calculations yet. Enter a measured area above.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Item</th><th>Area (sq ft)</th><th>Sheets</th><th>Screws</th><th>Compound gal</th><th>Total</th><th>Handed off</th></tr></thead>
            <tbody>{calcs.map((c) => {
              const r = (c.result ?? {}) as Record<string, number | null>;
              return (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td>{r.netAreaSqft ?? "—"}</td>
                  <td>{r.sheets ?? "—"}</td>
                  <td>{r.screws ?? "—"}</td>
                  <td>{r.compoundGal ?? "—"}</td>
                  <td>{r.total === null || r.total === undefined ? "Unpriced" : fmtMoney(r.total)}</td>
                  <td>{c.handedOffAt ? `${estimateName.get(c.estimateId ?? "") ?? "Estimate"} · ${fmtDate(c.handedOffAt)}` : "No"}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Recent estimate handoffs</h2>
          <p className="muted">These snapshots preserve the quantities used at handoff. Editing a measurement does not change an existing estimate.</p></div></div>
        {handoffs.length === 0 ? <p className="muted">No handoffs yet.</p> : (
          <ul>{handoffs.map((h) => <li key={h.id}>{h.name} → {estimateName.get(h.estimateId ?? "") ?? "Estimate"} ({fmtDate(h.handedOffAt)})</li>)}</ul>
        )}
      </section>
    </>
  );
}
