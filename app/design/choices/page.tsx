import { requireProject } from "@/lib/project";
import { HOME_STATUSES, listRooms, loadChoices } from "@/lib/queries/design";
import { ChoiceLine, EmptyCard, cc } from "@/components/design/ui";

export default async function ChoicesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const [all, rooms] = await Promise.all([loadChoices(project.id), listRooms(project.id)]);
  const q = (sp.q ?? "").trim().toLowerCase();
  const category = sp.category ?? "";
  const level = sp.floor ?? "";
  const state = sp.state ?? "";

  const categories = [...new Set(all.map((c) => c.item.category))].sort();
  const levels = [...new Set(rooms.map((r) => r.level).filter((l): l is string => !!l))];

  const rows = all.filter((c) => {
    if (category && c.item.category !== category) return false;
    if (level && c.room?.level !== level) return false;
    if (state === "budget_unset" && c.item.budgetAllowance != null) return false;
    if (state && state !== "budget_unset" && c.homeStatus !== state) return false;
    if (q) {
      const hay = [c.item.itemName, c.item.category, c.item.subcategory, c.room?.name, c.room?.code, c.selected?.name]
        .filter(Boolean).join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">Choices</p>
        <h1>Everything you&apos;ll choose for the house.</h1>
        <p className="muted">Search by room or item, see what is still open, and keep the planned amount beside each choice.</p>
      </header>

      <form method="get" className={cc("filters")}>
        <label>
          <span>Search</span>
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Faucet, lighting, kitchen" />
        </label>
        <label>
          <span>Category</span>
          <select name="category" defaultValue={category}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label>
          <span>Floor</span>
          <select name="floor" defaultValue={level}>
            <option value="">All floors</option>
            {levels.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
        <label>
          <span>View</span>
          <select name="state" defaultValue={state}>
            <option value="">All choices</option>
            {HOME_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            <option value="budget_unset">Budget not set</option>
          </select>
        </label>
        <button className="small-button" type="submit">Show</button>
      </form>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}>
          <div>
            <h2>{rows.length} {rows.length === 1 ? "choice" : "choices"}</h2>
            <p>{all.length} total design choices across the house.</p>
          </div>
        </div>
        {all.length === 0 ? (
          <EmptyCard title="No choices in this house yet." />
        ) : rows.length === 0 ? (
          <EmptyCard title="No choices match these filters." />
        ) : (
          <div className={cc("choiceList")}>
            {rows.map((c) => <ChoiceLine key={c.item.id} row={c} />)}
          </div>
        )}
      </section>
    </>
  );
}
