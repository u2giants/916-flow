import { saveBudgetLine } from "./actions";
import { Area, Check, Sel, Txt } from "./Fields";
import { BUCKETS, COST_CLASSES, PRICING_STATUSES, RESPONSIBILITIES, codeLabel, roomLabel } from "./options";

type Line = {
  id?: string; lineNo: number | null; description: string; bucket: string | null; costClass: string | null;
  pricingStatus: string | null; responsibility: string | null; original: string | null; allowance: string | null;
  contingency: string | null; forecastOverride: string | null; costCodeId: string | null; roomId: string | null;
  excludeFromConstruction: boolean; active: boolean; notes: string | null;
};

/** Create (no id) or edit (with id) a budget line. Used on /budget and /budget/[id]. */
export function BudgetLineForm({ line, codes, rooms, c }: {
  line?: Line;
  codes: { id: string; code: string; name: string }[];
  rooms: { id: string; code: string | null; name: string }[];
  c: (n: string) => string;
}) {
  return (
    <form action={saveBudgetLine} className={c("formGrid")}>
      {line?.id && <input type="hidden" name="id" value={line.id} />}
      <Txt name="line_no" label="Line #" type="number" value={line?.lineNo} />
      <Txt name="description" label="Description" value={line?.description} placeholder="e.g. Owner-supplied stone" required />
      <Txt name="original_budget" label="Original Budget" type="number" step="0.01" value={line?.original} />
      <Sel name="cost_code_id" label="Cost Code" blank="Unmapped" value={line?.costCodeId}
        options={codes.map((k) => ({ value: k.id, label: codeLabel(k) }))} />
      <Sel name="room_id" label="Room" blank="Project-wide" value={line?.roomId}
        options={rooms.map((r) => ({ value: r.id, label: roomLabel(r) }))} />
      <Sel name="budget_bucket" label="Bucket" blank="Not set" value={line?.bucket} options={BUCKETS} />
      <Sel name="cost_class" label="Cost Class" blank="Not set" value={line?.costClass} options={COST_CLASSES} />
      <Sel name="pricing_status" label="Pricing" blank="Not set" value={line?.pricingStatus} options={PRICING_STATUSES} />
      <Sel name="responsibility" label="Responsibility" blank="Not set" value={line?.responsibility} options={RESPONSIBILITIES} />
      <Txt name="allowance_amount" label="Allowance" type="number" step="0.01" value={line?.allowance} />
      <Txt name="contingency_amount" label="Contingency" type="number" step="0.01" value={line?.contingency} />
      <Txt name="forecast_override" label="Forecast Override" type="number" step="0.01" value={line?.forecastOverride} placeholder="Blank = automatic" />
      <Check name="exclude_from_construction" label="Exclude from construction total" checked={line?.excludeFromConstruction} />
      {line?.id && <Check name="active" label="Active" checked={line?.active} />}
      <Area name="notes" label="Notes" value={line?.notes} placeholder="Basis, source, assumptions, owner decision..." />
      <div><button className="primary-button" type="submit">{line?.id ? "Save line" : "Add budget line"}</button></div>
    </form>
  );
}
