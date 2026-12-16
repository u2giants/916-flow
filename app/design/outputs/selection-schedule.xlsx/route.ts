import { requireProject } from "@/lib/project";
import { buildDesignWorkbook } from "@/lib/design-workbook";

export async function GET() {
  const project = await requireProject();
  const buf = await buildDesignWorkbook(project.id, "schedule");
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="selection-schedule.xlsx"`,
    },
  });
}
