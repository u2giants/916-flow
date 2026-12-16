import Link from "next/link";
import { requireProject } from "@/lib/project";
import { listBoards, listRooms, roomLabel } from "@/lib/queries/design2";
import { createBoard } from "@/lib/queries/design2-actions";
import { EmptyCard, PageHead } from "@/components/design2/ui";

const STAGES = [
  ["gathering", "Gathering ideas"], ["ready", "Ready to review"], ["direction_chosen", "Direction chosen"], ["archived", "Archived"],
];

export default async function IdeasPage({ searchParams }: { searchParams: Promise<{ q?: string; stage?: string; level?: string; sort?: string }> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const [boards, rooms] = await Promise.all([listBoards(project.id, sp), listRooms(project.id)]);
  const levels = [...new Set(rooms.map((r) => r.level).filter((x): x is string => !!x))];
  const stageLabel = Object.fromEntries(STAGES);

  return (
    <>
      <PageHead eyebrow={`${project.name} · Ideas`} title="A place for the look and feel."
        actions={<a className="small-button" href="#quick-add">+ Save inspiration</a>}>
        Save photos, links, products, materials and references to the right room as soon as you find them.
      </PageHead>

      <section className="panel" id="quick-add">
        <details>
          <summary>+ Create ideas board</summary>
          <form action={createBoard} className="wizardGrid">
            <label>
              Room
              <select name="room_id" defaultValue="">
                <option value="">No room yet</option>
                {rooms.map((r) => <option key={r.id} value={r.id}>{roomLabel(r)}</option>)}
              </select>
            </label>
            <label>
              Board name
              <input name="name" placeholder="Materials and inspiration" required />
            </label>
            <div><button className="primary-button" type="submit">Create board</button></div>
          </form>
        </details>
      </section>

      <section className="panel">
        <form className="wizardGrid" method="get">
          <label>Find a board<input type="search" name="q" defaultValue={sp.q ?? ""} placeholder="Search room, board or direction…" /></label>
          <label>Floor
            <select name="level" defaultValue={sp.level ?? "all"}>
              <option value="all">All floors</option>
              {levels.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </label>
          <label>Stage
            <select name="stage" defaultValue={sp.stage ?? "all"}>
              <option value="all">All stages</option>
              {STAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label>Sort
            <select name="sort" defaultValue={sp.sort ?? "recent"}>
              <option value="recent">Recently updated</option>
              <option value="name">Board name</option>
              <option value="most">Most ideas</option>
            </select>
          </label>
          <div><button className="small-button" type="submit">Apply</button></div>
        </form>
        <p className="muted">{boards.length} boards shown</p>
      </section>

      {boards.length === 0 ? (
        <EmptyCard title="No ideas boards yet." href="/data" label="Open Data Bridge">
          Create a board above, or load rooms first from Data Bridge.
        </EmptyCard>
      ) : (
        <section className="browser-module__XAumMW__body">
          {boards.map((b) => (
            <Link key={b.id} href={`/design/ideas/${b.id}`} className="browser-module__XAumMW__board">
              <span className="browser-module__XAumMW__stage">{stageLabel[b.status] ?? b.status}</span>
              <strong>{b.name}</strong>
              <span className="browser-module__XAumMW__direction">{b.room ? roomLabel(b.room) : "No room yet"}</span>
              <small className="muted">{b.itemCount} ideas</small>
            </Link>
          ))}
        </section>
      )}
    </>
  );
}
