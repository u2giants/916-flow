import Link from "next/link";
import { requireProject } from "@/lib/project";
import { calcInvoices, loadBase } from "@/lib/queries/money";
import { createInvoice } from "@/components/money/actions";
import { Area, Empty, Notice, Sel, Txt, dash } from "@/components/money/Fields";
import { INVOICE_TYPES, LIEN_WAIVER_STATUSES, fmt, num } from "@/components/money/options";

const c = (n: string) => `payments-module__1AjZGW__${n}`;

export default async function PaymentsPage({ searchParams }: {
  searchParams: Promise<{ q?: string; approval?: string; msg?: string }>;
}) {
  const project = await requireProject();
  const sp = await searchParams;
  const base = await loadBase(project.id);
  const all = calcInvoices(base);
  const q = (sp.q ?? "").trim().toLowerCase();
  const approval = sp.approval === "Approved" ? "Approved" : "All";
  const list = all.filter((i) => {
    if (approval === "Approved" && i.approvalStatus !== "Approved") return false;
    if (!q) return true;
    const hay = [i.invoiceNumber, i.vendor, i.invoiceType, i.description, i.dueDate].filter(Boolean).join(" ").toLowerCase();
    return hay.includes(q);
  });
  const openItems = all.filter((i) => i.status !== "Void" && i.open > 0.005)
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  const payments = base.pays.filter((p) => p.status !== "Void").slice(0, 25);
  const invById = new Map(all.map((i) => [i.id, i]));

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">CASH CONTROL</p>
          <h1>Invoices, payments &amp; cash</h1>
          <p className="muted">Reconcile every bill to contract scope, room and cost-code allocations, retainage, lien waivers, approvals and actual payments.</p>
        </div>
      </section>

      <Notice msg={sp.msg} />

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Invoice register</h2>
            <p>Vendor, GC progress, consultant and owner-direct invoices with approval and payable status. {list.length} of {all.length} visible.</p>
          </div>
        </div>
        <form method="get" className={c("toolbar")}>
          <label>Search invoices
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Invoice, vendor, type or due date" />
          </label>
          <label>Approval
            <select name="approval" defaultValue={approval}>
              <option value="All">All approvals</option>
              <option value="Approved">Approved</option>
            </select>
          </label>
          <button className={c("linkButton")} type="submit">Filter</button>
        </form>

        {all.length === 0 ? (
          <Empty title="No invoices yet" text="Enter the first invoice below, or import vendor bills in Data Bridge." />
        ) : (
          <div className={c("tableWrap")}>
            <table className={c("table")}>
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Vendor</th>
                  <th>Type</th>
                  <th>Match</th>
                  <th className={c("money")}>Gross</th>
                  <th className={c("money")}>Stored</th>
                  <th className={c("money")}>Retainage</th>
                  <th className={c("money")}>Current due</th>
                  <th className={c("money")}>Paid</th>
                  <th className={c("money")}>Open</th>
                  <th>Approval</th>
                  <th>Lien waiver</th>
                  <th>Due</th>
                </tr>
              </thead>
              <tbody>
                {list.map((i) => (
                  <tr key={i.id}>
                    <td><Link href={`/payments/invoices/${i.id}`}>{dash(i.invoiceNumber)}</Link></td>
                    <td>{dash(i.vendor)}</td>
                    <td>{i.invoiceType}</td>
                    <td>{i.commitmentId || i.budgetLineId || i.lineCount > 0 ? "Matched" : "Unmatched"}</td>
                    <td className={c("money")}>{fmt(i.gross)}</td>
                    <td className={c("money")}>{fmt(i.stored)}</td>
                    <td className={c("money")}>{fmt(i.retainage)}</td>
                    <td className={c("money")}>{fmt(i.due)}</td>
                    <td className={c("money")}>{fmt(i.paid)}</td>
                    <td className={c("money")}>{fmt(i.open)}</td>
                    <td>{i.approvalStatus}</td>
                    <td>{i.lienWaiverStatus}</td>
                    <td>{dash(i.dueDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Cash requirement forecast</h2>
            <p>Open invoice balances, by due date. Payment milestones on purchase orders are added when purchase orders are entered.</p>
          </div>
        </div>
        {openItems.length === 0 ? (
          <p className={c("muted")}>No open invoice balances.</p>
        ) : (
          <div className={c("tableWrap")}>
            <table className={c("table")}>
              <thead><tr><th>Date</th><th>Source</th><th>Reference</th><th>Vendor</th><th>Status</th><th className={c("money")}>Amount</th></tr></thead>
              <tbody>
                {openItems.map((i) => (
                  <tr key={i.id}>
                    <td>{dash(i.dueDate)}</td>
                    <td>Open invoice</td>
                    <td>{dash(i.invoiceNumber)}</td>
                    <td>{dash(i.vendor)}</td>
                    <td>{i.approvalStatus === "Approved" ? "Approved" : "Awaiting approval"}</td>
                    <td className={c("money")}>{fmt(i.open)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Recent payments</h2>
            <p>Actual payment date, method, reference and clearing status.</p>
          </div>
        </div>
        {payments.length === 0 ? (
          <p className={c("muted")}>No payments recorded yet. Payments are recorded on each invoice once it is approved.</p>
        ) : (
          <div className={c("tableWrap")}>
            <table className={c("table")}>
              <thead><tr><th>Date</th><th>Invoice</th><th>Vendor</th><th>Method</th><th>Reference</th><th>Status</th><th className={c("money")}>Amount</th></tr></thead>
              <tbody>
                {payments.map((p) => {
                  const inv = invById.get(p.invoiceId);
                  return (
                    <tr key={p.id}>
                      <td>{dash(p.paymentDate)}</td>
                      <td>{inv ? <Link href={`/payments/invoices/${inv.id}`}>{dash(inv.invoiceNumber)}</Link> : "—"}</td>
                      <td>{dash(inv?.vendor ?? null)}</td>
                      <td>{dash(p.paymentMethod)}</td>
                      <td>{dash(p.reference)}</td>
                      <td>{p.status}</td>
                      <td className={c("money")}>{fmt(num(p.amount))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Enter invoice</h2>
            <p>Create the header first. Add room, cost-code and progress-billing allocations on the invoice page before approval.</p>
          </div>
        </div>
        <form action={createInvoice} className={c("formGrid")}>
          <Sel name="invoice_type" label="Invoice type" options={INVOICE_TYPES} value="Vendor" />
          <Txt name="invoice_number" label="Invoice number" placeholder="Vendor invoice / pay app no." />
          <Txt name="invoice_date" label="Invoice date" type="date" />
          <Txt name="received_date" label="Received date" type="date" />
          <Txt name="due_date" label="Due date" type="date" />
          <Sel name="vendor_id" label="Vendor" blank="Unassigned" options={base.vendors.map((v) => ({ value: v.id, label: v.name }))} />
          <Sel name="commitment_id" label="Commitment / contract" blank="Unmatched" options={base.commitments.map((k) => ({ value: k.id, label: `${k.reference ?? k.commitmentType} · ${k.description ?? ""}`.trim() }))} />
          <Sel name="budget_line_id" label="Primary budget line (optional)" blank="Allocate on detail page" options={base.lines.map((l) => ({ value: l.id, label: `${l.lineNo ?? ""} · ${l.description}`.trim() }))} />
          <Txt name="billing_period_start" label="Billing period start" type="date" />
          <Txt name="billing_period_end" label="Billing period end" type="date" />
          <Txt name="amount" label="Gross invoice amount" type="number" step="0.01" />
          <Txt name="prior_payments_claimed" label="Prior payments claimed" type="number" step="0.01" />
          <Txt name="stored_materials_amount" label="Stored materials" type="number" step="0.01" />
          <Txt name="retainage_amount" label="Retainage" type="number" step="0.01" />
          <Sel name="lien_waiver_status" label="Lien waiver" options={LIEN_WAIVER_STATUSES} value="Not Reviewed" />
          <Txt name="description" label="Description" placeholder="Billing scope / period description" />
          <Area name="notes" label="Notes" />
          <div><button className="primary-button" type="submit">Create invoice</button></div>
        </form>
      </section>
    </>
  );
}
