import Link from "next/link";
import { requireProject } from "@/lib/project";
import { budgetByCategory, loadRoomSummaries, loadChoices, money } from "@/lib/queries/design";
import { EmptyCard, Metric, cc } from "@/components/design/ui";

export default async function DesignBudgetPage() {
  const project = await requireProject();
  const [categories, rooms, choices] = await Promise.all([
    budgetByCategory(project.id), loadRoomSummaries(project.id), loadChoices(project.id),
  ]);
  const planned = choices.reduce((s, c) => s + Number(c.item.budgetAllowance ?? 0), 0);
  const spend = choices.reduce((s, c) => s + (c.cost ?? 0), 0);
  const unset = choices.filter((c) => c.item.budgetAllowance == null).length;
  const quotes = choices.filter((c) => c.selected && c.cost == null).length;

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">Design budget</p>
        <h1>Keep the design plan in view.</h1>
        <p className="muted">Planned amounts come from the choices underneath them. Selected prices are shown beside them so the gap is visible.</p>
      </header>

      <div className="metric-grid">
        <Metric label="Planned amount" value={money(planned)} />
        <Metric label="Selected price" value={money(spend)} hint="Chosen products with a known price" />
        <Metric label="Choices without a budget" value={unset} />
        <Metric label="Selected but quote only" value={quotes} hint="Price not known yet" />
      </div>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}><div><h2>By category</h2><p>Room-level choices roll up here by category.</p></div></div>
        {categories.length === 0 ? <EmptyCard title="No categories yet." /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Category</th><th>Choices</th><th>Budget not set</th><th>Planned</th><th>Chosen spend</th></tr></thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.category}><td>{c.category}</td><td>{c.count}</td><td>{c.unset}</td><td>{money(c.planned)}</td><td>{money(c.chosenSpend)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}><div><h2>By room</h2><p>Each room carries its own selections and planned amounts.</p></div></div>
        {rooms.length === 0 ? <EmptyCard title="No rooms yet." /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Room</th><th>Planned</th><th>Selected spend</th><th>Open choices</th></tr></thead>
              <tbody>
                {rooms.map((r) => (
                  <tr key={r.room.id}>
                    <td><Link href={`/finishes/${r.room.id}`}>{r.room.code ? `${r.room.code} · ` : ""}{r.room.name}</Link></td>
                    <td>{money(r.planned)}</td><td>{money(r.spend)}</td><td>{r.open}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
