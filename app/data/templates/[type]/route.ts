import { TEMPLATES, type ImportType } from "@/lib/import/templates";
import { buildWorkbook } from "@/lib/import/engine";
import { getCurrentProject } from "@/lib/project";

export async function GET(_req: Request, { params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  if (!(type in TEMPLATES)) return new Response("Unknown template", { status: 404 });
  const project = await getCurrentProject();
  const buf = await buildWorkbook(type as ImportType, project?.name ?? "");
  return new Response(new Uint8Array(buf), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="homebuild-${type}-template.xlsx"`,
    },
  });
}
