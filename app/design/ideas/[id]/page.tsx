import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProject } from "@/lib/project";
import { getBoard, listBoardItems, listChoices, roomLabel } from "@/lib/queries/design2";
import { addIdea, updateBoard } from "@/lib/queries/design2-actions";
import { EmptyCard, Metric, PageHead, money } from "@/components/design2/ui";

const ITEM_TYPES = [
  ["inspiration", "Inspiration"], ["material", "Material / finish"], ["sample", "Sample"], ["reference", "Reference"],
  ["furniture", "Furniture"], ["lighting", "Lighting"], ["bath", "Bath & faucets"], ["cabinetry", "Cabinetry & built-ins"], ["other", "Other"],
];
const TYPE_LABEL = Object.fromEntries(ITEM_TYPES);

export default async function IdeaBoardPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ kind?: string; q?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const project = await requireProject();
  const board = await getBoard(project.id, id);
  if (!board) notFound();
  const [items, choices] = await Promise.all([
    listBoardItems(project.id, id, sp.kind, sp.q),
    listChoices(project.id),
  ]);
  const roomChoices = choices.filter((c) => !board.roomId || c.roomId === board.roomId);
  const allItems = await listBoardItems(project.id, id);

  return (
    <>
      <PageHead eyebrow={`${board.room ? roomLabel(board.room) : "No room"} · Ideas`} title={board.name}
        actions={<><Link className="small-button" href="/design/ideas">Ideas</Link><Link className="small-button" href={`/design/ideas/${id}/canvas`}>Creative canvas</Link></>}>
        Collect the references, finishes, furniture, and little details that define how this room should feel.
      </PageHead>

      <section className="metric-grid">
        <Metric label="Ideas" value={allItems.length} />
        <Metric label="Stage" value={board.status.replace(/_/g, " ")} />
        <Metric label="Linked choices" value={allItems.filter((i) => i.choiceId).length} />
      </section>

      <section className="panel">
        <h2>Room inspiration</h2>
        <form className="wizardGrid" method="get">
          <label>Type
            <select name="kind" defaultValue={sp.kind ?? "all"}>
              <option value="all">All types</option>
              {ITEM_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label>Search<input name="q" defaultValue={sp.q ?? ""} placeholder="Search this board…" /></label>
          <div><button className="small-button" type="submit">Search</button></div>
        </form>
        <p className="muted">{items.length} of {allItems.length} ideas</p>
      </section>

      {items.length === 0 ? (
        <EmptyCard title="Your room starts with an idea.">Save a photo, material, product or reference and build the room’s visual direction.</EmptyCard>
      ) : (
        <section className="panel">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Idea</th><th>Type</th><th>Source</th><th>Reference price</th><th>Link</th></tr></thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id}>
                    <td><strong>{i.title}</strong>{i.notes ? <div className="muted">{i.notes}</div> : null}
                      {i.imagePath ? <div><img src={i.imagePath} alt={i.title} style={{ maxWidth: 160, borderRadius: 6 }} /></div> : null}</td>
                    <td>{TYPE_LABEL[i.itemType] ?? i.itemType}</td>
                    <td>{i.sourceLabel ?? "Unknown"}</td>
                    <td>{money(i.priceAmount)}</td>
                    <td>{i.externalUrl ? <a href={i.externalUrl} target="_blank" rel="noreferrer">Open link</a> : "None"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="panel" id="save-inspiration">
        <h2>Add an idea</h2>
        <p className="muted">Save a reference to the room, and connect it to a specific choice when that relationship already exists.</p>
        <details>
          <summary>+ Save inspiration</summary>
          <form action={addIdea} className="wizardGrid">
            <input type="hidden" name="board_id" value={id} />
            <label>Title<input name="title" placeholder="Warm limestone vanity reference" required /></label>
            <label>Type
              <select name="item_type" defaultValue="inspiration">
                {ITEM_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label>Connect to choice
              <select name="choice_group_id" defaultValue="">
                <option value="">Room board only</option>
                {roomChoices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label>Source / vendor<input name="source_label" placeholder="Pinterest, showroom, vendor…" /></label>
            <label>Reference price<input name="price_amount" type="number" step="0.01" min="0" /></label>
            <label>Link<input name="external_url" type="url" placeholder="https://…" /></label>
            <label>Photo<input name="image" type="file" accept="image/*" /></label>
            <label>Notes<textarea name="notes" placeholder="What do we like about it? Color, shape, mood…" /></label>
            <div><button className="primary-button" type="submit">Save idea</button></div>
          </form>
        </details>
      </section>

      <section className="panel">
        <h2>Room direction</h2>
        <p className="muted">Keep the simple design brief beside the inspiration instead of in a construction note.</p>
        <form action={updateBoard} className="wizardGrid">
          <input type="hidden" name="board_id" value={id} />
          <label>Board name<input name="name" defaultValue={board.name} /></label>
          <label>Direction<input name="design_direction" defaultValue={board.designDirection ?? ""} placeholder="Warm, calm, tailored…" /></label>
          <label>Palette<input name="palette" defaultValue={board.palette ?? ""} placeholder="Cream stone, oak, aged brass…" /></label>
          <label>Board stage
            <select name="status" defaultValue={board.status}>
              <option value="gathering">Gathering ideas</option>
              <option value="ready">Ready to review</option>
              <option value="direction_chosen">Direction chosen</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label>Notes<textarea name="notes" defaultValue={board.notes ?? ""} placeholder="Anything we want the designer to remember…" /></label>
          <div><button className="primary-button" type="submit">Save room direction</button></div>
        </form>
      </section>

      <section className="panel">
        <h2>Back to the room</h2>
        <p className="muted">Ideas stay connected to the room’s actual homeowner choices.</p>
        <Link className="small-button" href="/design/ideas">Back to ideas</Link>
      </section>
    </>
  );
}
