import Link from "next/link";
import { requireProject } from "@/lib/project";
import { loadChoices, loadRoomSummaries, listDecisions, money } from "@/lib/queries/design";
import { ChoiceLine, EmptyCard, Metric, cc } from "@/components/design/ui";

export default async function DesignHomePage() {
  const project = await requireProject();
  const [choices, rooms, decisions] = await Promise.all([
    loadChoices(project.id), loadRoomSummaries(project.id), listDecisions(project.id),
  ]);
  const chosen = choices.filter((c) => c.homeStatus === "chosen");
  const open = choices.filter((c) => c.homeStatus !== "chosen" && c.homeStatus !== "not_needed");
  const openDecisions = decisions.filter((d) => d.state === "needs_decision");
  const planned = choices.reduce((s, c) => s + Number(c.item.budgetAllowance ?? 0), 0);

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">Design</p>
        <h1>Our home.</h1>
        <p className="muted">One simple place to see the rooms, the plan, and the choices still ahead.</p>
        <div className="small-button-row">
          <Link className="small-button" href="/design/choices">See choices</Link>
          <Link className="small-button" href="/design/selections">Selections</Link>
          <Link className="small-button" href="/finishes">Finish Matrix</Link>
          <Link className="small-button" href="/design/decisions">Open decisions</Link>
          <Link className="small-button" href="/design/review">Review &amp; sign off</Link>
          <Link className="small-button" href="/design/outputs">Design outputs</Link>
        </div>
      </header>

      <div className="metric-grid">
        <Metric label="Choices" value={choices.length} hint={`${chosen.length} chosen, ${open.length} still open`} />
        <Metric label="Planned amount" value={money(planned)} hint="From choices that have a budget" />
        <Metric label="Open decisions" value={openDecisions.length} hint="Questions waiting for one answer" />
        <Metric label="Rooms signed off" value={`${rooms.filter((r) => r.signedAt && !r.stale).length} of ${rooms.length}`} />
      </div>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}>
          <div><h2>Needs your attention</h2><p>Start with the biggest open choices.</p></div>
          <Link className="small-button" href="/design/choices">See all choices</Link>
        </div>
        {open.length === 0 ? (
          <EmptyCard title={choices.length ? "Every choice has an answer." : "No choices yet."} />
        ) : (
          <div className={cc("choiceList")}>{open.slice(0, 8).map((c) => <ChoiceLine key={c.item.id} row={c} />)}</div>
        )}
      </section>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}>
          <div><h2>Rooms</h2><p>Open a room to see its choices and its finish matrix.</p></div>
        </div>
        {rooms.length === 0 ? (
          <EmptyCard title="No rooms yet." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Room</th><th>Choices</th><th>Chosen</th><th>Open</th><th>Sign-off</th></tr></thead>
              <tbody>
                {rooms.map((r) => (
                  <tr key={r.room.id}>
                    <td><Link href={`/finishes/${r.room.id}`}>{r.room.code ? `${r.room.code} · ` : ""}{r.room.name}</Link></td>
                    <td>{r.choices.length}</td>
                    <td>{r.chosen}</td>
                    <td>{r.open}</td>
                    <td>{r.stale ? "Stale" : r.signedAt ? "Signed" : "Not signed"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}>
          <div><h2>Recently chosen</h2><p>The latest finished decisions collect here.</p></div>
        </div>
        {chosen.length === 0 ? (
          <EmptyCard title="Nothing chosen yet." />
        ) : (
          <div className={cc("choiceList")}>{chosen.slice(0, 8).map((c) => <ChoiceLine key={c.item.id} row={c} />)}</div>
        )}
      </section>
    </>
  );
}
