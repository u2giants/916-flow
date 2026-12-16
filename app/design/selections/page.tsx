import Link from "next/link";
import { eq } from "drizzle-orm";
import { requireProject } from "@/lib/project";
import { getDb, schema } from "@/lib/db/client";
import { HOME_STATUSES, homeStatusLabel, listDecisions, listRooms, loadChoices, money } from "@/lib/queries/design";
import { EmptyCard, cc } from "@/components/design/ui";

export default async function SelectionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const db = await getDb();
  const [choices, rooms, decisions, procurement] = await Promise.all([
    loadChoices(project.id),
    listRooms(project.id),
    listDecisions(project.id),
    db.select().from(schema.procurementItems).where(eq(schema.procurementItems.projectId, project.id)),
  ]);
  const poBy = new Map(procurement.filter((p) => p.finishItemId).map((p) => [p.finishItemId as string, p]));
  const deadlineBy = new Map<string, string>();
  for (const d of decisions) {
    if (d.finishItemId && d.dueDate && d.state === "needs_decision") deadlineBy.set(d.finishItemId, d.dueDate);
  }
  const q = (sp.q ?? "").trim().toLowerCase();
  const rows = choices.filter((c) => {
    if (sp.floor && c.room?.level !== sp.floor) return false;
    if (sp.room && c.item.roomId !== sp.room) return false;
    if (sp.category && c.item.category !== sp.category) return false;
    if (sp.state && c.homeStatus !== sp.state) return false;
    if (sp.deadline === "open" && !deadlineBy.has(c.item.id)) return false;
    if (sp.deadline === "none" && deadlineBy.has(c.item.id)) return false;
    if (q) {
      const hay = [c.item.itemName, c.room?.name, c.room?.code, c.selected?.name, c.selected?.sku, poBy.get(c.item.id)?.poNumber]
        .filter(Boolean).join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const levels = [...new Set(rooms.map((r) => r.level).filter((l): l is string => !!l))];
  const categories = [...new Set(choices.map((c) => c.item.category))].sort();

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">Selections workspace</p>
        <h1>One row from choice to release.</h1>
        <p className="muted">Each choice with its selected product, money, status, purchase order and owner deadline.</p>
        <div className="small-button-row">
          <Link className="small-button" href="/design/selections/export.xlsx">Export Excel</Link>
          <Link className="small-button" href="/design/selection-boards">Selection boards</Link>
        </div>
      </header>

      <form method="get" className={cc("filters")}>
        <label><span>Search</span><input name="q" defaultValue={sp.q ?? ""} placeholder="Room, product, SKU, PO" /></label>
        <label>
          <span>Floor</span>
          <select name="floor" defaultValue={sp.floor ?? ""}>
            <option value="">All floors</option>
            {levels.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
        <label>
          <span>Room</span>
          <select name="room" defaultValue={sp.room ?? ""}>
            <option value="">All rooms</option>
            {rooms.map((r) => <option key={r.id} value={r.id}>{r.code ? `${r.code} · ` : ""}{r.name}</option>)}
          </select>
        </label>
        <label>
          <span>Category</span>
          <select name="category" defaultValue={sp.category ?? ""}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label>
          <span>Status</span>
          <select name="state" defaultValue={sp.state ?? ""}>
            <option value="">All statuses</option>
            {HOME_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <label>
          <span>Owner deadline</span>
          <select name="deadline" defaultValue={sp.deadline ?? ""}>
            <option value="">Any deadline</option>
            <option value="open">Open decision with a date</option>
            <option value="none">No current deadline</option>
          </select>
        </label>
        <button className="small-button" type="submit">Apply</button>
      </form>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}>
          <div><h2>{rows.length} selections</h2><p>Every stage links back to its current choice.</p></div>
        </div>
        {choices.length === 0 ? (
          <EmptyCard title="No selections yet." />
        ) : rows.length === 0 ? (
          <EmptyCard title="No selections match these filters." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Room</th><th>Choice</th><th>Selected product</th><th>Planned</th><th>Selected price</th><th>Status</th><th>PO</th><th>ETA</th><th>Owner deadline</th></tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const po = poBy.get(c.item.id);
                  const eta = po?.expectedDeliveryDate ?? null;
                  return (
                    <tr key={c.item.id}>
                      <td>{c.room ? `${c.room.code ? c.room.code + " · " : ""}${c.room.name}` : "Project-wide"}</td>
                      <td><Link href={`/design/choice/${c.item.id}`}>{c.item.itemName ?? c.item.product ?? "Choice"}</Link><div className="muted">{c.item.category}</div></td>
                      <td>{c.selected ? c.selected.name : <span className="muted">Not selected</span>}</td>
                      <td>{c.item.budgetAllowance == null ? "Not set" : money(Number(c.item.budgetAllowance))}</td>
                      <td>{c.cost == null ? "-" : money(c.cost)}</td>
                      <td>{homeStatusLabel(c.homeStatus)}</td>
                      <td>{po?.poNumber ?? "-"}</td>
                      <td>{eta ?? (c.item.leadTimeDays ? `${c.item.leadTimeDays} days lead` : "-")}</td>
                      <td>{deadlineBy.get(c.item.id) ?? "-"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

