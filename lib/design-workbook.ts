import "server-only";
import ExcelJS from "exceljs";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { homeStatusLabel, loadChoices, PRICE_TYPES, type ChoiceRow } from "@/lib/queries/design";

type Column = { header: string; width: number; value: (c: ChoiceRow, po: { poNumber: string | null; expectedDeliveryDate: string | null } | undefined) => string | number | null };

const roomLabel = (c: ChoiceRow) => (c.room ? `${c.room.code ? c.room.code + " · " : ""}${c.room.name}` : "Project-wide");

const COLUMNS: Record<"ffe" | "schedule" | "selections", Column[]> = {
  ffe: [
    { header: "Room", width: 30, value: (c) => roomLabel(c) },
    { header: "Level", width: 14, value: (c) => c.room?.level ?? null },
    { header: "Category", width: 22, value: (c) => c.item.category },
    { header: "Choice", width: 34, value: (c) => c.item.itemName ?? c.item.product ?? null },
    { header: "Product", width: 34, value: (c) => c.selected?.name ?? null },
    { header: "Brand", width: 18, value: (c) => c.selected?.brand ?? null },
    { header: "Model", width: 18, value: (c) => c.selected?.model ?? null },
    { header: "SKU", width: 16, value: (c) => c.selected?.sku ?? null },
    { header: "Finish", width: 18, value: (c) => c.selected?.finish ?? null },
    { header: "Color", width: 14, value: (c) => c.selected?.color ?? null },
    { header: "Vendor", width: 22, value: (c) => c.selected?.vendorName ?? null },
    { header: "Quantity", width: 12, value: (c) => (c.selected?.quantity != null ? Number(c.selected.quantity) : null) },
    { header: "Unit", width: 10, value: (c) => c.selected?.unit ?? null },
    { header: "Price", width: 14, value: (c) => c.cost },
    { header: "Price type", width: 12, value: (c) => PRICE_TYPES.find((p) => p.value === c.selected?.priceType)?.label ?? null },
    { header: "Product link", width: 40, value: (c) => c.selected?.productUrl ?? null },
    { header: "Choice ID", width: 38, value: (c) => c.item.id },
    { header: "Product ID", width: 38, value: (c) => c.selected?.id ?? null },
  ],
  schedule: [
    { header: "Room", width: 30, value: (c) => roomLabel(c) },
    { header: "Category", width: 22, value: (c) => c.item.category },
    { header: "Choice", width: 34, value: (c) => c.item.itemName ?? c.item.product ?? null },
    { header: "Status", width: 16, value: (c) => homeStatusLabel(c.homeStatus) },
    { header: "Planned amount", width: 16, value: (c) => (c.item.budgetAllowance != null ? Number(c.item.budgetAllowance) : null) },
    { header: "Selected product", width: 34, value: (c) => c.selected?.name ?? null },
    { header: "Selected price", width: 16, value: (c) => c.cost },
    { header: "PO", width: 16, value: (_c, po) => po?.poNumber ?? null },
    { header: "ETA", width: 14, value: (_c, po) => po?.expectedDeliveryDate ?? null },
    { header: "Choice ID", width: 38, value: (c) => c.item.id },
  ],
  selections: [
    { header: "Room", width: 30, value: (c) => roomLabel(c) },
    { header: "Floor", width: 14, value: (c) => c.room?.level ?? null },
    { header: "Category", width: 22, value: (c) => c.item.category },
    { header: "Choice", width: 34, value: (c) => c.item.itemName ?? c.item.product ?? null },
    { header: "Selected product", width: 34, value: (c) => c.selected?.name ?? null },
    { header: "SKU", width: 16, value: (c) => c.selected?.sku ?? null },
    { header: "Planned amount", width: 16, value: (c) => (c.item.budgetAllowance != null ? Number(c.item.budgetAllowance) : null) },
    { header: "Selected price", width: 16, value: (c) => c.cost },
    { header: "Status", width: 16, value: (c) => homeStatusLabel(c.homeStatus) },
    { header: "PO", width: 16, value: (_c, po) => po?.poNumber ?? null },
  ],
};

export type WorkbookKind = keyof typeof COLUMNS;

/** Builds one sheet of current choices. ffe lists only choices with a selected product. */
export async function buildDesignWorkbook(projectId: string, kind: WorkbookKind): Promise<Buffer> {
  const db = await getDb();
  const [choices, procurement] = await Promise.all([
    loadChoices(projectId),
    db.select().from(schema.procurementItems).where(eq(schema.procurementItems.projectId, projectId)),
  ]);
  const poBy = new Map(procurement.filter((p) => p.finishItemId).map((p) => [p.finishItemId as string, p]));
  const rows = kind === "ffe" ? choices.filter((c) => c.selected) : choices;

  const wb = new ExcelJS.Workbook();
  wb.created = new Date();
  const ws = wb.addWorksheet(kind === "ffe" ? "FFE" : kind === "schedule" ? "Selection Schedule" : "Selections");
  const cols = COLUMNS[kind];
  ws.columns = cols.map((c) => ({ header: c.header, key: c.header, width: c.width }));
  ws.getRow(1).font = { bold: true };
  for (const c of rows) {
    const po = poBy.get(c.item.id);
    const values: Record<string, string | number | null> = {};
    for (const col of cols) values[col.header] = col.value(c, po ? { poNumber: po.poNumber, expectedDeliveryDate: po.expectedDeliveryDate } : undefined);
    ws.addRow(values);
  }
  ws.views = [{ state: "frozen", ySplit: 1 }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}
