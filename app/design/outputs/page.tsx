import Link from "next/link";
import { requireProject } from "@/lib/project";
import { loadChoices, selectedProducts } from "@/lib/queries/design";
import { Metric, cc } from "@/components/design/ui";

export default async function DesignOutputsPage() {
  const project = await requireProject();
  const [choices, selected] = await Promise.all([loadChoices(project.id), selectedProducts(project.id)]);

  const outputs = [
    { href: "/design/outputs/ffe.xlsx", title: "FFE schedule", kind: "Excel", body: "Selected products by room and category, with brand, model, SKU, finish, vendor, quantity, price and IDs." },
    { href: "/design/outputs/tear-sheets.pdf", title: "Product tear sheets", kind: "Print page", body: "One presentation page per selected product, with photo, room and choice context, vendor, price and link. Print or save as PDF from your browser." },
    { href: "/design/outputs/selection-schedule.xlsx", title: "Selection schedule", kind: "Excel", body: "Every choice with planned amount, status, selected product, purchase order and delivery date." },
    { href: "/design/selections/export.xlsx", title: "Selections export", kind: "Excel", body: "The selections tracker as a spreadsheet." },
  ];

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">Design outputs</p>
        <h1>Shareable files from current project truth.</h1>
        <p className="muted">Outputs are generated live from the current choices and selected products.</p>
      </header>

      <div className="metric-grid">
        <Metric label="Choices" value={choices.length} />
        <Metric label="Selected products" value={selected.length} />
      </div>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}><div><h2>Files</h2></div></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Output</th><th>Type</th><th>What it contains</th><th /></tr></thead>
            <tbody>
              {outputs.map((o) => (
                <tr key={o.href}>
                  <td><strong>{o.title}</strong></td>
                  <td>{o.kind}</td>
                  <td>{o.body}</td>
                  <td><Link className="small-button" href={o.href}>Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
