import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProject } from "@/lib/project";
import { getRoom, loadChoices, listDecisions, decisionStateLabel, money } from "@/lib/queries/design";
import { addChoice, archiveChoice } from "@/app/design/actions";
import { ChoiceLine, EmptyCard, StatusChip, cc } from "@/components/design/ui";

export default async function RoomFinishPage({ params }: { params: Promise<{ id: string }> }) {
  const project = await requireProject();
  const { id } = await params;
  const room = await getRoom(project.id, id);
  if (!room) notFound();
  const [choices, decisions] = await Promise.all([loadChoices(project.id), listDecisions(project.id)]);
  const mine = choices.filter((c) => c.item.roomId === room.id);
  const roomDecisions = decisions.filter((d) => d.roomId === room.id);
  const categories = [...new Set(mine.map((c) => c.item.category))].sort();
  const planned = mine.reduce((s, c) => s + Number(c.item.budgetAllowance ?? 0), 0);
  const spend = mine.reduce((s, c) => s + (c.cost ?? 0), 0);

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">Room finish control</p>
        <h1>{room.level ? `${room.level} · ` : ""}{room.code ? `${room.code} · ` : ""}{room.name}</h1>
        <p className="muted">{room.roomType ?? "Room"}{room.areaSqft ? ` · ${Number(room.areaSqft)} sq ft` : ""}</p>
        <div className="small-button-row">
          <Link className="small-button" href="/finishes">Finish matrix</Link>
          <Link className="small-button" href="/design/review">Review &amp; sign off</Link>
          <Link className="small-button" href="/design/decisions">Decisions</Link>
        </div>
      </header>

      <div className="metric-grid">
        <div className="metric-card"><span className="muted">Choices</span><strong>{mine.length}</strong><small className="muted">{mine.filter((c) => c.homeStatus === "chosen").length} chosen</small></div>
        <div className="metric-card"><span className="muted">Planned</span><strong>{money(planned)}</strong></div>
        <div className="metric-card"><span className="muted">Selected spend</span><strong>{money(spend)}</strong></div>
        <div className="metric-card"><span className="muted">Open decisions</span><strong>{roomDecisions.filter((d) => d.state === "needs_decision").length}</strong></div>
      </div>

      {mine.length === 0 ? <EmptyCard title="No choices in this room yet." /> : categories.map((cat) => (
        <section key={cat} className={cc("section")}>
          <div className={cc("sectionHeader")}><div><h2>{cat}</h2><p>{mine.filter((c) => c.item.category === cat).length} controlled items</p></div></div>
          <div className={cc("choiceList")}>
            {mine.filter((c) => c.item.category === cat).map((c) => (
              <div key={c.item.id} className="panel">
                <ChoiceLine row={c} />
                <div className="small-button-row">
                  <StatusChip status={c.homeStatus} />
                  <form action={archiveChoice}>
                    <input type="hidden" name="choiceId" value={c.item.id} />
                    <button className="small-button" type="submit">Archive choice</button>
                  </form>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}><div><h2>Decisions in this room</h2></div></div>
        {roomDecisions.length === 0 ? <EmptyCard title="No decisions for this room." /> : (
          <ul>{roomDecisions.map((d) => <li key={d.id}><strong>{d.title}</strong> <span className="muted">{decisionStateLabel(d.state)}</span></li>)}</ul>
        )}
      </section>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}><div><h2>Add a choice</h2><p>Add a new item this room needs a decision on.</p></div></div>
        <form action={addChoice} className="panel form-grid">
          <input type="hidden" name="roomId" value={room.id} />
          <label><span>Item name *</span><input name="itemName" required /></label>
          <label><span>Category *</span><input name="category" list="design-categories" required /></label>
          <datalist id="design-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
          <label><span>Subcategory</span><input name="subcategory" /></label>
          <label><span>Manufacturer</span><input name="manufacturer" /></label>
          <label><span>Product</span><input name="product" /></label>
          <label><span>Finish</span><input name="finish" /></label>
          <label><span>Color</span><input name="color" /></label>
          <label><span>Unit</span><input name="unit" placeholder="ea, sf, lf" /></label>
          <label><span>Base quantity</span><input name="baseQuantity" type="number" step="0.001" min="0" /></label>
          <label><span>Planned amount ($)</span><input name="budgetAllowance" type="number" step="0.01" min="0" /></label>
          <label><span>Lead time (days)</span><input name="leadTimeDays" type="number" min="0" /></label>
          <label><span>Notes</span><textarea name="notes" rows={3} /></label>
          <div><button className="primary-button" type="submit">Add choice</button></div>
        </form>
      </section>
    </>
  );
}
