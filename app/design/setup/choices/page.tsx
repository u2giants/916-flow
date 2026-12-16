import Link from "next/link";
import { requireProject } from "@/lib/project";
import { listChoices, listRooms, roomLabel } from "@/lib/queries/design2";
import { addChoice, setChoiceStatus } from "@/lib/queries/design2-actions";
import { EmptyCard, PageHead, money } from "@/components/design2/ui";

const CATEGORIES = ["Lighting", "Plumbing Fixtures", "Bathroom Hardware & Accessories", "Flooring", "Tile / Stone / Countertops", "Cabinetry / Millwork", "Appliances / Equipment", "Doors / Architectural", "Paint / Wall finish", "Furniture", "Other"];

export default async function ChoiceBudgetsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const [choices, rooms] = await Promise.all([listChoices(project.id), listRooms(project.id)]);
  const needle = (sp.q ?? "").trim().toLowerCase();
  const shown = choices.filter((c) => !needle || `${c.name} ${c.room?.name ?? ""}`.toLowerCase().includes(needle));

  return (
    <>
      <PageHead eyebrow="Design Setup · Choices" title="Design choice budgets"
        actions={<Link className="small-button" href="/design/setup">Setup</Link>}>
        Owner setup for room-by-room budget values. Blank budget means it has not been set yet; it is not treated as $0.
      </PageHead>

      <section className="panel">
        <h2>Add a choice or allowance placeholder</h2>
        <p className="muted">Create the selection before the exact product is known. Add products and pricing later.</p>
        <form action={addChoice} className="wizardGrid">
          <label>Choice name<input name="name" placeholder="Kitchen pendant allowance" required /></label>
          <label>Category
            <select name="category_code" defaultValue="">
              <option value="">Uncategorized</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label>Room
            <select name="room_id" defaultValue="">
              <option value="">Whole house / room TBD</option>
              {rooms.map((r) => <option key={r.id} value={r.id}>{roomLabel(r)}</option>)}
            </select>
          </label>
          <label>Requirement
            <select name="requirement_level" defaultValue="required">
              <option value="required">Required</option>
              <option value="optional">Optional</option>
              <option value="confirm">Confirm if needed</option>
            </select>
          </label>
          <label>Budget / allowance<input name="budget_amount" type="number" step="0.01" min="0" placeholder="Leave blank if unknown" /></label>
          <label>Notes<input name="notes" placeholder="Client description, allowance intent, sourcing note…" /></label>
          <div><button className="primary-button" type="submit">Create choice</button></div>
        </form>
        <p className="muted"><Link href="/locations">Create new room</Link></p>
      </section>

      <section className="panel">
        <form className="wizardGrid" method="get">
          <label>Search<input type="search" name="q" defaultValue={sp.q ?? ""} placeholder="Faucet, kitchen, sofa…" /></label>
          <div><button className="small-button" type="submit">Search</button></div>
        </form>
      </section>

      {shown.length === 0 ? (
        <EmptyCard title="No choices yet.">Add a choice above. Each one can be tied to a room.</EmptyCard>
      ) : (
        <section className="panel">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Choice</th><th>Room</th><th>Requirement</th><th>Budget</th><th>Status</th><th>Change status</th></tr></thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.name}</strong>{c.categoryCode ? <div className="muted">{c.categoryCode}</div> : null}</td>
                    <td>{c.room ? roomLabel(c.room) : "Whole house / room TBD"}</td>
                    <td>{c.requirementLevel}</td>
                    <td>{money(c.budgetAmount)}</td>
                    <td>{c.status}</td>
                    <td>
                      <form action={setChoiceStatus}>
                        <input type="hidden" name="choice_id" value={c.id} />
                        <select name="status" defaultValue={c.status}>
                          <option value="open">Open</option>
                          <option value="approved">Approved</option>
                        </select>{" "}
                        <button className="small-button" type="submit">Save</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
