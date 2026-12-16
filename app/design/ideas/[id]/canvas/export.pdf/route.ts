import { requireProject } from "@/lib/project";
import { getBoard, listBoardItems, listCanvasItems, listCanvasPages, listChoices, roomLabel } from "@/lib/queries/design2";

export const dynamic = "force-dynamic";

const esc = (s: string | null | undefined) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

/** Print-friendly board. Use the browser's "Save as PDF" on this page. */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const project = await requireProject();
  const board = await getBoard(project.id, id);
  if (!board) return new Response("Not found", { status: 404 });
  const pages = await listCanvasPages(project.id, id);
  const wanted = new URL(request.url).searchParams.get("page");
  const page = pages.find((p) => p.id === wanted) ?? pages[0];
  const [ideas, choices, layers] = await Promise.all([
    listBoardItems(project.id, id),
    listChoices(project.id),
    page ? listCanvasItems(project.id, page.id) : Promise.resolve([]),
  ]);
  const ideaById = new Map(ideas.map((i) => [i.id, i]));
  const choiceById = new Map(choices.map((c) => [c.id, c]));

  const boxes = layers.map((l) => {
    const idea = l.refId ? ideaById.get(l.refId) : undefined;
    const choice = l.refId ? choiceById.get(l.refId) : undefined;
    const label = l.kind === "idea" ? idea?.title : l.kind === "choice" ? choice?.name : l.text;
    const img = l.kind === "idea" && idea?.imagePath ? `<img src="${esc(idea.imagePath)}" alt="" style="width:100%">` : "";
    const bg = l.kind === "swatch" ? esc(l.color ?? "#ccc") : l.kind === "note" ? "#fff8c4" : "#fff";
    return `<div class="card" style="left:${l.x}px;top:${l.y}px;width:${l.w}px;background:${bg}">${img}<small>${esc(l.kind)}</small><div><strong>${esc(label ?? "")}</strong></div></div>`;
  }).join("\n");

  const pageW = page?.width ?? 1600;
  const pageH = page?.height ?? 1000;
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>${esc(board.name)} - Board PDF</title>
<style>
  @page { size: landscape; margin: 12mm; }
  body { font-family: system-ui, sans-serif; color: #222; margin: 0; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .meta { color: #666; font-size: 12px; margin-bottom: 12px; }
  .stage { position: relative; width: ${pageW}px; height: ${pageH}px; max-width: 100%; background: ${esc(page?.background ?? "#fff")}; border: 1px solid #ddd; }
  .card { position: absolute; border: 1px solid #bbb; border-radius: 6px; padding: 6px; box-sizing: border-box; font-size: 12px; }
  .card img { border-radius: 4px; display: block; }
  .card small { color: #666; }
  @media print { .noprint { display: none; } }
</style></head>
<body>
  <p class="noprint"><button onclick="window.print()">Print / Save as PDF</button></p>
  <h1>${esc(board.name)}</h1>
  <div class="meta">${esc(board.room ? roomLabel(board.room) : "No room")} · ${esc(page?.name ?? "")} · ${esc(project.name)}</div>
  <div class="stage">
${boxes}
  </div>
</body></html>`;

  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
