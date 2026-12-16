import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProject } from "@/lib/project";
import { getBoard, listBoardItems, listCanvasItems, listCanvasPages, listChoices, roomLabel } from "@/lib/queries/design2";
import { addCanvasItem, addCanvasPage, deleteCanvasItem, saveCanvasPage } from "@/lib/queries/design2-actions";
import { EmptyCard, PageHead } from "@/components/design2/ui";
import { CanvasBoard, type CanvasCard } from "@/components/design2/CanvasBoard";

export default async function CanvasPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const project = await requireProject();
  const board = await getBoard(project.id, id);
  if (!board) notFound();
  const pages = await listCanvasPages(project.id, id);
  const page = pages.find((p) => p.id === sp.page) ?? pages[0] ?? null;
  const [ideas, choices, layers] = await Promise.all([
    listBoardItems(project.id, id),
    listChoices(project.id),
    page ? listCanvasItems(project.id, page.id) : Promise.resolve([]),
  ]);
  const ideaById = new Map(ideas.map((i) => [i.id, i]));
  const choiceById = new Map(choices.map((c) => [c.id, c]));

  const cards: CanvasCard[] = layers.map((l) => {
    const idea = l.refId ? ideaById.get(l.refId) : undefined;
    const choice = l.refId ? choiceById.get(l.refId) : undefined;
    const label = l.kind === "idea" ? idea?.title ?? "Removed idea"
      : l.kind === "choice" ? choice?.name ?? "Removed choice"
      : l.kind === "swatch" ? l.text ?? "Swatch" : l.text ?? "Design note";
    return {
      id: l.id, kind: l.kind, label, color: l.color, x: l.x, y: l.y, w: l.w, h: l.h,
      detail: l.kind === "idea" ? idea?.sourceLabel ?? undefined : undefined,
      imagePath: l.kind === "idea" ? idea?.imagePath : null,
    };
  });

  return (
    <>
      <PageHead eyebrow={`Creative canvas · ${board.room ? roomLabel(board.room) : "No room"}`} title={board.name}
        actions={<>
          <Link className="small-button" href={`/design/ideas/${id}/canvas/export.pdf${page ? `?page=${page.id}` : ""}`}>Board PDF</Link>
          <Link className="small-button" href={`/design/ideas/${id}`}>List board</Link>
        </>}>
        Arrange inspiration, live Choice cards, text, and swatches freely. Canvas position is presentation only and never changes the selection.
      </PageHead>

      <section className="panel">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {pages.map((p) => (
            <Link key={p.id} className={`small-button${page?.id === p.id ? " active" : ""}`} href={`?page=${p.id}`}>{p.name}</Link>
          ))}
        </div>
        <form action={addCanvasPage} style={{ marginTop: 8, display: "flex", gap: 8 }}>
          <input type="hidden" name="board_id" value={id} />
          <input name="name" placeholder="Page name" />
          <button className="small-button" type="submit">+ Page</button>
        </form>
      </section>

      {!page ? (
        <EmptyCard title="Add the first page to start the canvas." />
      ) : (
        <>
          <section className="panel">
            <details>
              <summary>Page appearance</summary>
              <form action={saveCanvasPage} className="wizardGrid">
                <input type="hidden" name="page_id" value={page.id} />
                <label>Page width<input name="width" type="number" defaultValue={page.width} min={400} max={6000} /></label>
                <label>Page height<input name="height" type="number" defaultValue={page.height} min={400} max={6000} /></label>
                <label>Page background<input name="background" type="color" defaultValue={page.background} /></label>
                <div><button className="small-button" type="submit">Save page appearance</button></div>
              </form>
            </details>
          </section>

          <section className="panel">
            <h2>Add to canvas</h2>
            <div className="wizardGrid">
              <form action={addCanvasItem}>
                <input type="hidden" name="page_id" value={page.id} />
                <input type="hidden" name="kind" value="idea" />
                <label>Ideas &amp; images
                  <select name="ref_id" required defaultValue="">
                    <option value="" disabled>Choose an idea</option>
                    {ideas.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}
                  </select>
                </label>
                <button className="small-button" type="submit" disabled={ideas.length === 0}>Add idea</button>
              </form>
              <form action={addCanvasItem}>
                <input type="hidden" name="page_id" value={page.id} />
                <input type="hidden" name="kind" value="choice" />
                <label>Choices
                  <select name="ref_id" required defaultValue="">
                    <option value="" disabled>Choose a choice</option>
                    {choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
                <button className="small-button" type="submit" disabled={choices.length === 0}>Add choice</button>
              </form>
              <form action={addCanvasItem}>
                <input type="hidden" name="page_id" value={page.id} />
                <input type="hidden" name="kind" value="note" />
                <label>Text<textarea name="text" placeholder="Design note" required /></label>
                <button className="small-button" type="submit">Add text</button>
              </form>
              <form action={addCanvasItem}>
                <input type="hidden" name="page_id" value={page.id} />
                <input type="hidden" name="kind" value="swatch" />
                <label>Swatch<input name="color" type="color" defaultValue="#c8b89a" /></label>
                <label>Swatch name<input name="text" placeholder="Swatch name" /></label>
                <button className="small-button" type="submit">Add swatch</button>
              </form>
            </div>
          </section>

          {cards.length === 0 ? (
            <EmptyCard title="This page is empty.">Add an idea, choice, note or swatch above, then drag it into place.</EmptyCard>
          ) : (
            <CanvasBoard pageId={page.id} width={page.width} height={page.height} background={page.background} cards={cards} />
          )}

          <section className="panel">
            <h2>Layers · {layers.length}</h2>
            <ul>
              {cards.map((c) => (
                <li key={c.id}>
                  {c.label} <small className="muted">({c.kind})</small>
                  <form action={deleteCanvasItem} style={{ display: "inline" }}>
                    <input type="hidden" name="item_id" value={c.id} />
                    <button className="small-button" type="submit">Remove</button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}
