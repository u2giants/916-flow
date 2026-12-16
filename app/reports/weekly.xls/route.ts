import { requireProject } from "@/lib/project";
import { weeklyWorkbook } from "@/components/overview/weekly-export";

export async function GET() {
  const project = await requireProject();
  const wb = await weeklyWorkbook(project.id, project.name);
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="weekly-owner-report.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
