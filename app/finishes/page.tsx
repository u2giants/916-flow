import Link from "next/link";
import { requireProject } from "@/lib/project";
import { budgetByCategory, loadRoomSummaries, money } from "@/lib/queries/design";
import { EmptyCard, cc } from "@/components/design/ui";

export default async function FinishMatrixPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const [rooms, categories] = await Promise.all([loadRoomSummaries(project.id), budgetByCategory(project.id)]);
  const q = (sp.q ?? "").trim().toLowerCase();
  const levels = [...new Set(rooms.map((r) => r.room.level).filter((l): l is string => !!l))];
  const shown = rooms.filter((r) => {
    if (sp.floor && r.room.level !== sp.floor) return false;
    if (sp.status === "selection" && r.open === 0) return false;
    if (sp.status === "pricing" && r.unpriced === 0) return false;
    if (sp.status === "approval" && r.openDecisions === 0 && !r.stale) return false;
    if (q && ![r.room.name, r.room.code, r.room.roomType].filter(Boolean).join(" ").toLowerCase().includes(q)) return false;
    return true;
  });
  const matrixCategories = [...new Set(rooms.flatMap((r) => r.choices.map((c) => c.item.category)))].sort();

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">Design &amp; finish control</p>
        <h1>Room Finish &amp; Selection Matrix</h1>
        <p className="muted">Every design selection by room, with the selected product cost and category budgets. Open a room for its choices.</p>
      </header>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}><div><h2>Design budget categories</h2><p>Missing budgets stay visibly unset rather than becoming $0 targets.</p></div></div>
        {categories.length === 0 ? <EmptyCard title="No categories yet." /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Category</th><th>Choices</th><th>Need budget</th><th>Planned</th><th>Chosen spend</th></tr></thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.category}>
                    <td>{c.category}</td><td>{c.count}</td><td>{c.unset}</td><td>{money(c.planned)}</td><td>{money(c.chosenSpend)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <form method="get" className={cc("filters")}>
        <label><span>Search room or type</span><input name="q" defaultValue={sp.q ?? ""} /></label>
        <label>
          <span>Level</span>
          <select name="floor" defaultValue={sp.floor ?? ""}>
            <option value="">All levels</option>
            {levels.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
        <label>
          <span>Room state</span>
          <select name="status" defaultValue={sp.status ?? ""}>
            <option value="">All room states</option>
            <option value="selection">Selection required</option>
            <option value="pricing">Needs pricing</option>
            <option value="approval">Approval attention</option>
          </select>
        </label>
        <button className="small-button" type="submit">Apply</button>
      </form>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}><div><h2>Room-by-room matrix</h2><p>Open a room for specifications and its choices.</p></div></div>
        {rooms.length === 0 ? <EmptyCard title="No rooms yet." /> : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Level / Room</th><th>Choices</th><th>Chosen</th><th>Open</th><th>Unpriced</th><th>Open decisions</th><th>Planned</th><th>Selected spend</th><th>Sign-off</th></tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.room.id}>
                    <td><Link href={`/finishes/${r.room.id}`}>{r.room.code ? `${r.room.code} · ` : ""}{r.room.name}</Link><div className="muted">{r.room.level}</div></td>
                    <td>{r.choices.length}</td>
                    <td>{r.chosen}</td>
                    <td>{r.open}</td>
                    <td>{r.unpriced}</td>
                    <td>{r.openDecisions}</td>
                    <td>{money(r.planned)}</td>
                    <td>{money(r.spend)}</td>
                    <td>{r.stale ? "Stale" : r.signedAt ? "Signed" : "Not signed"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {matrixCategories.length > 0 && rooms.length > 0 ? (
        <section className={cc("section")}>
          <div className={cc("sectionHeader")}><div><h2>Rooms by category</h2><p>Chosen of total choices in each room and category.</p></div></div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Room</th>{matrixCategories.map((c) => <th key={c}>{c}</th>)}</tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.room.id}>
                    <td><Link href={`/finishes/${r.room.id}`}>{r.room.name}</Link></td>
                    {matrixCategories.map((c) => {
                      const inCat = r.choices.filter((x) => x.item.category === c);
                      return <td key={c}>{inCat.length ? `${inCat.filter((x) => x.homeStatus === "chosen").length} / ${inCat.length}` : "-"}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </>
  );
}
