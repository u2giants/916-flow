import { requireProject } from "@/lib/project";
import { weeklyPrintHtml } from "@/components/overview/weekly-export";

// The weekly owner report as a print-friendly page. PDF generation needs a headless browser,
// so the page is served as HTML and "Print > Save as PDF" produces the PDF.
export async function GET() {
  const project = await requireProject();
  const html = await weeklyPrintHtml(project, project.id);
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `inline; filename="weekly-owner-report.html"`,
      "Cache-Control": "no-store",
    },
  });
}
