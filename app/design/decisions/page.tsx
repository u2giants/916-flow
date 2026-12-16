import Link from "next/link";
import { requireProject } from "@/lib/project";
import { DECISION_STATES, RESPONSIBLE, decisionStateLabel, listDecisions, listRooms, loadChoices } from "@/lib/queries/design";
import { addDecision, updateDecision } from "@/app/design/actions";
import { EmptyCard, cc } from "@/components/design/ui";

export default async function DecisionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const [decisions, rooms, choices] = await Promise.all([listDecisions(project.id), listRooms(project.id), loadChoices(project.id)]);
  const q = (sp.q ?? "").trim().toLowerCase();
  const roomName = (id: string | null) => {
    const r = rooms.find((x) => x.id === id);
    return r ? `${r.code ? r.code + " · " : ""}${r.name}` : "Project-wide";
  };
  const shown = decisions.filter((d) => {
    if (sp.state && d.state !== sp.state) return false;
    if (sp.room && d.roomId !== sp.room) return false;
    if (sp.responsible && d.responsibleParty !== sp.responsible) return false;
    if (q && !`${d.title} ${d.context ?? ""}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const open = decisions.filter((d) => d.state === "needs_decision").length;

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">Design decisions</p>
        <h1>Decisions, without the noise.</h1>
        <p className="muted">Design questions that need one clear answer. A decision never changes the room budget or orders a product.</p>
      </header>

      <form method="get" className={cc("filters")}>
        <label>
          <span>State</span>
          <select name="state" defaultValue={sp.state ?? ""}>
            <option value="">All</option>
            {DECISION_STATES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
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
          <span>Leading</span>
          <select name="responsible" defaultValue={sp.responsible ?? ""}>
            <option value="">Anyone</option>
            {RESPONSIBLE.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </label>
        <label><span>Search</span><input name="q" defaultValue={sp.q ?? ""} /></label>
        <button className="small-button" type="submit">Apply</button>
      </form>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}><div><h2>{open} need a decision</h2><p>{decisions.length} total</p></div></div>
        {shown.length === 0 ? <EmptyCard title={decisions.length ? "No decisions match these filters." : "No decisions yet."} /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Question</th><th>Room</th><th>Leading</th><th>Target date</th><th>State</th><th>Answer</th></tr></thead>
              <tbody>
                {shown.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <strong>{d.title}</strong>
                      {d.context ? <div className="muted">{d.context}</div> : null}
                      {d.finishItemId ? <div><Link href={`/design/choice/${d.finishItemId}`}>Open related choice</Link></div> : null}
                    </td>
                    <td>{roomName(d.roomId)}</td>
                    <td>{RESPONSIBLE.find((r) => r.value === d.responsibleParty)?.label ?? d.responsibleParty}</td>
                    <td>{d.dueDate ?? "-"}</td>
                    <td>{decisionStateLabel(d.state)}</td>
                    <td>
                      <form action={updateDecision} className="form-grid">
                        <input type="hidden" name="decisionId" value={d.id} />
                        <input name="answer" defaultValue={d.answer ?? ""} placeholder="Final answer" />
                        <div className="small-button-row">
                          {DECISION_STATES.map((s) => (
                            <button key={s.value} className="small-button" type="submit" name="state" value={s.value}>{s.label}</button>
                          ))}
                        </div>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}><div><h2>What do we need to decide?</h2><p>Use this for a real design question with one final answer.</p></div></div>
        <form action={addDecision} className="panel form-grid">
          <label><span>Question *</span><input name="title" required placeholder="Which stone should we use?" /></label>
          <label>
            <span>Room</span>
            <select name="roomId" defaultValue="">
              <option value="">Project-wide</option>
              {rooms.map((r) => <option key={r.id} value={r.id}>{r.code ? `${r.code} · ` : ""}{r.name}</option>)}
            </select>
          </label>
          <label>
            <span>Related choice</span>
            <select name="finishItemId" defaultValue="">
              <option value="">No specific choice</option>
              {choices.map((c) => <option key={c.item.id} value={c.item.id}>{c.room?.code ? `${c.room.code} · ` : ""}{c.item.itemName ?? c.item.product}</option>)}
            </select>
          </label>
          <label>
            <span>Leading</span>
            <select name="responsibleParty" defaultValue="us">
              {RESPONSIBLE.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          <label><span>Target date</span><input name="dueDate" type="date" /></label>
          <label><span>What should we keep in mind?</span><textarea name="context" rows={3} /></label>
          <div><button className="primary-button" type="submit">Add decision</button></div>
        </form>
      </section>
    </>
  );
}
