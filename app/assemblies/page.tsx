import Link from "next/link";
import { requireProject } from "@/lib/project";
import { loadBase } from "@/lib/queries/money";
import { addAssemblyComponent, addTemplateLine, createAssembly, createEstimateTemplate } from "@/components/money/actions";
import { Area, Empty, Notice, Sel, Txt, dash } from "@/components/money/Fields";
import { COST_TYPES, num } from "@/components/money/options";

const c = (n: string) => `assemblies-module__SAdeYq__${n}`;

export default async function AssembliesPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const base = await loadBase(project.id);
  const assemblyList = base.assemblyList;
  const templates = base.templates;
  const catItems = base.catItems;
  const comps = base.assemblyParts;
  const tLines = base.templateLines;

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">REUSABLE ESTIMATING LOGIC</p>
          <h1>Assemblies &amp; Estimate Templates</h1>
          <p className="muted">Version reusable formulas and draft estimate structures without allowing reusable-source changes to rewrite project history.</p>
        </div>
        <div className={c("toolbar")}>
          <Link className={c("linkButton")} href="/cost-catalog">Cost Catalog</Link>
          <Link className={c("linkButton")} href="/scope">Estimates →</Link>
        </div>
      </section>

      <Notice msg={sp.msg} />

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Assemblies</h2>
            <p>An assembly composes material, labor, subcontract, equipment and service components with explicit UOM and waste.</p>
          </div>
        </div>
        {assemblyList.length === 0 ? (
          <Empty title="No assemblies yet" text="Create an assembly below, then add its components from the cost catalog." href="/cost-catalog" action="Open Cost Catalog" />
        ) : (
          <div className="table-wrap">
            <table className={c("table")}>
              <thead><tr><th>Assembly</th><th>Current Version</th><th>Input UOM</th><th>Components</th><th>Versions</th><th>Project Applies</th></tr></thead>
              <tbody>
                {assemblyList.map((a) => {
                  const parts = comps.filter((p) => p.assemblyId === a.id);
                  return (
                    <tr key={a.id}>
                      <td><strong>{a.assemblyCode}</strong> {a.name}{a.description ? <div className={c("muted")}>{a.description}</div> : null}</td>
                      <td>v1</td>
                      <td>{dash(a.inputUom)}</td>
                      <td>
                        {parts.length === 0 ? "None" : parts.map((p) => (
                          <div key={p.id}>{p.costType} · {p.description}{p.quantityPerUnit ? ` · ${num(p.quantityPerUnit)} ${p.uom ?? ""}` : ""}{p.wastePercent ? ` · ${num(p.wastePercent)}% waste` : ""}</div>
                        ))}
                      </td>
                      <td>1</td>
                      <td>Not applied</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <form action={createAssembly} className={c("formGrid")}>
          <Txt name="assembly_code" label="Code" placeholder="ASM-WALL-01" required />
          <Txt name="name" label="Name" placeholder="Interior partition" required />
          <Txt name="input_uom" label="Input UOM" placeholder="sf, lf, ea" />
          <Area name="description" label="Description" />
          <div><button className={c("darkButton")} type="submit">Create assembly</button></div>
        </form>
        {assemblyList.length > 0 && (
          <form action={addAssemblyComponent} className={c("formGrid")}>
            <Sel name="assembly_id" label="Assembly" options={assemblyList.map((a) => ({ value: a.id, label: `${a.assemblyCode} · ${a.name}` }))} />
            <Sel name="cost_type" label="Cost type" options={COST_TYPES} value="Material" />
            <Txt name="description" label="Component" required />
            <Sel name="catalog_item_id" label="Catalog item" blank="Not linked" options={catItems.map((i) => ({ value: i.id, label: `${i.itemCode} · ${i.name}` }))} />
            <Txt name="uom" label="UOM" />
            <Txt name="quantity_per_unit" label="Quantity per unit" type="number" step="0.001" />
            <Txt name="waste_percent" label="Waste %" type="number" step="0.01" />
            <div><button className={c("linkButton")} type="submit">Add component</button></div>
          </form>
        )}
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Estimate templates</h2>
            <p>Templates create draft estimate structure only. Application does not claim project quantity, price, scope or verification as complete.</p>
          </div>
        </div>
        {templates.length === 0 ? (
          <p className={c("muted")}>No estimate templates yet.</p>
        ) : (
          <div className="table-wrap">
            <table className={c("table")}>
              <thead><tr><th>Template</th><th>Current Version</th><th>Draft Lines</th><th>Versions</th><th>Project Applies</th><th>State</th></tr></thead>
              <tbody>
                {templates.map((t) => {
                  const lines = tLines.filter((l) => l.templateId === t.id);
                  return (
                    <tr key={t.id}>
                      <td><strong>{t.templateCode}</strong> {t.name}</td>
                      <td>v1</td>
                      <td>{lines.length}</td>
                      <td>1</td>
                      <td>Not applied</td>
                      <td>Draft structure only</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <form action={createEstimateTemplate} className={c("formGrid")}>
          <Txt name="template_code" label="Code" placeholder="TPL-OWNER-01" required />
          <Txt name="name" label="Name" placeholder="Owner baseline estimate" required />
          <Area name="description" label="Description" />
          <div><button className={c("darkButton")} type="submit">Create estimate template</button></div>
        </form>
        {templates.length > 0 && (
          <form action={addTemplateLine} className={c("formGrid")}>
            <Sel name="template_id" label="Template" options={templates.map((t) => ({ value: t.id, label: `${t.templateCode} · ${t.name}` }))} />
            <Txt name="description" label="Line description" required />
            <Sel name="assembly_id" label="Assembly" blank="No assembly" options={assemblyList.map((a) => ({ value: a.id, label: `${a.assemblyCode} · ${a.name}` }))} />
            <Txt name="uom" label="UOM" />
            <div><button className={c("linkButton")} type="submit">Add template line</button></div>
          </form>
        )}
      </section>
    </>
  );
}
