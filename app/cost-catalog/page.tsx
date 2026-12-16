import Link from "next/link";
import { requireProject } from "@/lib/project";
import { calcCatalog, loadBase } from "@/lib/queries/money";
import { addPriceObservation, createCostItem } from "@/components/money/actions";
import { Area, Empty, Notice, Sel, Txt, dash } from "@/components/money/Fields";
import { COST_TYPES, PRICE_SOURCES, fmt2 } from "@/components/money/options";

const c = (n: string) => `cost-catalog-module__tIfeNa__${n}`;

const PRICE_STATES = [
  { value: "current", label: "Current price evidence (≤90d)" },
  { value: "stale", label: "Stale price evidence (>90d)" },
  { value: "none", label: "No price evidence" },
];

export default async function CostCatalogPage({ searchParams }: {
  searchParams: Promise<{ q?: string; type?: string; price_state?: string; price_source?: string; msg?: string }>;
}) {
  const project = await requireProject();
  const sp = await searchParams;
  const base = await loadBase(project.id);
  const rows = calcCatalog(base);
  const q = (sp.q ?? "").trim().toLowerCase();
  const type = COST_TYPES.includes(sp.type ?? "") ? sp.type! : "All";
  const priceState = PRICE_STATES.some((s) => s.value === sp.price_state) ? sp.price_state! : "All";
  const priceSource = PRICE_SOURCES.includes(sp.price_source ?? "") ? sp.price_source! : "All";

  const list = rows.filter((r) => {
    if (type !== "All" && r.costType !== type) return false;
    if (priceState !== "All" && r.priceState !== priceState) return false;
    if (priceSource !== "All" && r.latestSource !== priceSource) return false;
    if (!q) return true;
    return [r.itemCode, r.name, r.manufacturer, r.model, r.sku].filter(Boolean).join(" ").toLowerCase().includes(q);
  });

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">REUSABLE COST SOURCE</p>
          <h1>Cost Catalog &amp; Price History</h1>
          <p className="muted">Reusable cost identity stays stable while vendor and market prices accumulate as dated evidence. A new observation never changes a project estimate.</p>
        </div>
        <div className={c("toolbar")}>
          <Link className={c("linkButton")} href="/scope">Scope &amp; Estimates →</Link>
        </div>
      </section>

      <Notice msg={sp.msg} />

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Reusable catalog</h2>
            <p>Catalog item identity, type, UOM and cost code are reusable. The displayed price is only the latest dated observation.</p>
          </div>
          <span className="count-pill">{list.length} of {rows.length}</span>
        </div>
        <form method="get" className={c("filters")}>
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Search code, item, manufacturer, model or SKU" />
          <select name="type" defaultValue={type}>
            <option value="All">All types</option>
            {COST_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select name="price_state" defaultValue={priceState}>
            <option value="All">All price evidence</option>
            {PRICE_STATES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          <select name="price_source" defaultValue={priceSource}>
            <option value="All">All latest sources</option>
            {PRICE_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <button className={c("darkButton")} type="submit">Apply</button>
          <Link href="/cost-catalog">Reset</Link>
        </form>

        {rows.length === 0 ? (
          <Empty title="The cost catalog is empty" text="Add a reusable cost item below, or import cost data in Data Bridge." />
        ) : (
          <div className="table-wrap">
            <table className={c("table")}>
              <thead>
                <tr>
                  <th>Code / Item</th><th>Type</th><th>Cost Code</th><th>Default UOM</th>
                  <th className={c("num")}>Latest Unit Cost</th><th>Source / Effective</th><th>History</th><th>Estimate Uses</th>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.itemCode}</strong><div className={c("muted")}>{r.name}</div></td>
                    <td>{r.costType}</td>
                    <td>{dash(r.costCode)}</td>
                    <td>{dash(r.defaultUom)}</td>
                    <td className={c("num")}>{r.latestUnitCost === null ? "No price" : fmt2(r.latestUnitCost)}</td>
                    <td>{r.latestSource ? `${r.latestSource} · ${r.latestDate}` : "—"}
                      {r.priceState === "stale" && <div className={c("warning")}>Stale</div>}</td>
                    <td>{r.observations}</td>
                    <td>{r.estimateUses}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Add reusable cost item</h2>
            <p>Price is deliberately not entered here. Create the identity first, then add one or more dated price observations.</p>
          </div>
        </div>
        <form action={createCostItem} className={c("formGrid")}>
          <Txt name="item_code" label="Item code" placeholder="MAT-TILE-001" required />
          <Txt name="name" label="Name" placeholder="Porcelain wall tile" required />
          <Sel name="cost_type" label="Cost type" options={COST_TYPES} value="Material" />
          <Txt name="default_uom" label="Default UOM" placeholder="sf, lf, ea, hr, day, lot" />
          <Sel name="cost_code_id" label="Cost code" blank="No default cost code" options={base.codes.map((k) => ({ value: k.id, label: `${k.code} · ${k.name}` }))} />
          <Txt name="manufacturer" label="Manufacturer" />
          <Txt name="model" label="Model" />
          <Txt name="sku" label="SKU" />
          <Area name="description" label="Description" />
          <Area name="notes" label="Notes" />
          <div><button className={c("darkButton")} type="submit">Create catalog item</button></div>
        </form>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Record a price observation</h2>
            <p>Each observation is dated evidence. The most recent effective date is the one shown in the catalog.</p>
          </div>
        </div>
        {rows.length === 0 ? (
          <p className={c("muted")}>Add a catalog item first.</p>
        ) : (
          <form action={addPriceObservation} className={c("formGrid")}>
            <Sel name="catalog_item_id" label="Catalog item" options={rows.map((r) => ({ value: r.id, label: `${r.itemCode} · ${r.name}` }))} />
            <Txt name="unit_cost" label="Unit cost" type="number" step="0.0001" required />
            <Sel name="source" label="Source" options={PRICE_SOURCES} value="Manual" />
            <Sel name="vendor_id" label="Vendor" blank="No vendor" options={base.vendors.map((v) => ({ value: v.id, label: v.name }))} />
            <Txt name="effective_date" label="Effective date" type="date" required />
            <Area name="notes" label="Notes" />
            <div><button className={c("darkButton")} type="submit">Record price</button></div>
          </form>
        )}
      </section>
    </>
  );
}
