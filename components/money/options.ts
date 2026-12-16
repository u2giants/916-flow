// Option lists and formatting helpers shared by the money pages and actions.

export const BUCKETS = ["Gc Proposal", "Owner Direct", "Owner Finish", "Soft Cost", "Permit Fee", "Consultant", "Ffe", "Contingency", "Allowance", "Other"];
export const COST_CLASSES = ["Construction", "Soft Cost", "Ffe", "Contingency", "Other"];
export const PRICING_STATUSES = ["Priced", "Allowance", "Budget", "Unpriced", "Committed", "Closed"];
export const RESPONSIBILITIES = ["Gc", "Owner", "Architect", "Designer", "Vendor", "Shared", "Tbd"];

export const COMMITMENT_TYPES = ["Gc Contract", "Subcontract", "Purchase Order", "Owner Direct", "Professional Service", "Other"];
export const COMMITMENT_STATUSES = ["Draft", "Pending", "Approved", "Closed", "Cancelled"];

export const INVOICE_TYPES = ["Gc Progress", "Vendor", "Consultant", "Owner Direct", "Other"];
export const INVOICE_STATUSES = ["Draft", "Received", "Approved", "Partially Paid", "Paid", "Void"];
export const LIEN_WAIVER_STATUSES = ["Not Reviewed", "Not Required", "Requested", "Conditional Received", "Unconditional Received", "Verified", "Missing"];
export const APPROVAL_STAGES = ["Review", "Owner approval", "Payment authorization"];
export const PAYMENT_STATUSES = ["Issued", "Cleared", "Void"];
export const WAIVER_TYPES = ["Conditional Progress", "Unconditional Progress", "Conditional Final", "Unconditional Final"];
export const WAIVER_STATUSES = ["Missing", "Requested", "Received", "Verified", "Waived", "Not Required"];

export const CHANGE_SOURCES = ["Owner Request", "Gc Request", "Designer Request", "Architect Request", "Rfi", "Submittal", "Field Condition", "Code Requirement", "Unforeseen Condition", "Value Engineering", "Allowance Reconciliation", "Other"];
export const COST_IMPACTS = ["Unknown", "No Cost", "Credit", "Added Cost", "Tbd"];

export const CLIENT_KINDS = ["Proposal", "Pay Application"];
export const CLIENT_STATES = ["Draft", "Issued", "Approved", "Paid", "Void"];

export const COST_TYPES = ["Material", "Labor", "Subcontract", "Equipment", "Service"];
export const PRICE_SOURCES = ["Vendor Quote", "Vendor Catalog", "Website", "Invoice", "Estimate", "Contract", "Manual", "Other"];

const money0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const money2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Whole-dollar display, the same as the original summary cards. Negative values keep their sign. */
export function fmt(v: number): string {
  const r = Math.round(v);
  return money0.format(Object.is(r, -0) ? 0 : r);
}
export function fmt2(v: number): string {
  return money2.format(v);
}
export function pct(v: number): string {
  return `${Math.round(v * 10) / 10}%`;
}

/** Converts a numeric-column string or null to a plain number (0 when empty). */
export function num(v: string | number | null | undefined): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reads a money/number form field. Blank gives null; commas and $ are tolerated. */
export function formNumber(v: FormDataEntryValue | null): string | null {
  const s = String(v ?? "").replace(/[$,\s]/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? String(n) : null;
}
export function formText(v: FormDataEntryValue | null): string | null {
  const s = String(v ?? "").trim();
  return s ? s : null;
}
export function formDate(v: FormDataEntryValue | null): string | null {
  const s = String(v ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}
export function formUuid(v: FormDataEntryValue | null): string | null {
  const s = String(v ?? "").trim();
  return UUID_RE.test(s) ? s : null;
}
export function formBool(v: FormDataEntryValue | null): boolean {
  return v === "on" || v === "true" || v === "1";
}

/** Human label for a room / cost code choice in selects and tables. */
export function roomLabel(r: { code: string | null; name: string }): string {
  return r.code ? `${r.code} · ${r.name}` : r.name;
}
export function codeLabel(c: { code: string; name: string }): string {
  return `${c.code} · ${c.name}`;
}
