import { requireProject } from "@/lib/project";
import { listBoards, listRooms, loadChoices, money } from "@/lib/queries/design";
import { addBoard } from "@/app/design/actions";
import { EmptyCard, cc } from "@/components/design/ui";

export default async function SelectionBoardsPage() {
  const project = await requireProject();
  const [boards, rooms, choices] = await Promise.all([
    listBoards(project.id), listRooms(project.id), loadChoices(project.id),
  ]);
  const roomName = (id: string | null) => {
    const r = rooms.find((x) => x.id === id);
    return r ? `${r.code ? r.code + " · " : ""}${r.name}` : "Project-wide";
  };
  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">Design</p>
        <h1>Selection boards</h1>
        <p className="muted">Bring products and placeholders together for each room.</p>
      </header>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}><div><h2>Create selection board</h2><p>One board, one room, one budget.</p></div></div>
        <form action={addBoard} className="panel form-grid">
          <label><span>Board name</span><input name="name" required /></label>
          <label>
            <span>Room</span>
            <select name="roomId" defaultValue="">
              <option value="">Project-wide</option>
              {rooms.map((r) => <option key={r.id} value={r.id}>{r.code ? `${r.code} · ` : ""}{r.name}</option>)}
            </select>
          </label>
          <label><span>Board budget (USD)</span><input name="budget" type="number" step="0.01" min="0" /></label>
          <div><button className="primary-button" type="submit">Create board</button></div>
        </form>
      </section>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}><div><h2>{boards.length} {boards.length === 1 ? "board" : "boards"}</h2></div></div>
        {boards.length === 0 ? (
          <EmptyCard title="No selection boards yet." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Board</th><th>Room</th><th>Board budget</th><th>Choices in room</th><th>Planned in room</th></tr></thead>
              <tbody>
                {boards.map((b) => {
                  const inRoom = choices.filter((c) => c.item.roomId === b.roomId);
                  const planned = inRoom.reduce((s, c) => s + Number(c.item.budgetAllowance ?? 0), 0);
                  return (
                    <tr key={b.id}>
                      <td><strong>{b.name}</strong></td>
                      <td>{roomName(b.roomId)}</td>
                      <td>{b.budget == null ? "Not set" : money(Number(b.budget))}</td>
                      <td>{inRoom.length}</td>
                      <td>{money(planned)}</td>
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
