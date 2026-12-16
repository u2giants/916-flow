import Link from "next/link";
import { requireProject } from "@/lib/project";
import { calcInvoices, loadBase } from "@/lib/queries/money";
import { markInvoicePaid, markInvoiceUnpaid } from "@/components/money/actions";
import { Empty, dash } from "@/components/money/Fields";
import { fmt } from "@/components/money/options";

const c = (n: string) => `bookkeeping-module__33zpwa__${n}`;

export default async function BookkeepingPage() {
  const project = await requireProject();
  const base = await loadBase(project.id);
  const bills = calcInvoices(base).filter((i) => i.isApproved);
  const lineFor = (invoiceId: string, budgetLineId: string | null) => {
    const fromLines = base.invLines.find((l) => l.invoiceId === invoiceId && l.budgetLineId);
    return budgetLineId ?? fromLines?.budgetLineId ?? null;
  };
  const basisOf = (invoiceId: string, budgetLineId: string | null) => {
    const id = lineFor(invoiceId, budgetLineId);
    const line = base.lines.find((l) => l.id === id);
    return line?.pricingStatus === "Allowance" ? "Allowance" : "Contract";
  };
  const billed = bills.reduce((s, b) => s + b.due, 0);
  const paid = bills.reduce((s, b) => s + b.paid, 0);

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">BOOKKEEPING</p>
          <h1>Bills &amp; payments</h1>
          <p className="muted">Every approved bill in one place. Mark each one paid or unpaid as the money actually moves. The paid total ties to the owner budget.</p>
        </div>
        <div className={c("toolbar")}>
          <Link className={c("linkButton")} href="/bookkeeping/budget">Read-only budget</Link>
          <Link className={c("linkButton")} href="/payments">Full cash control</Link>
        </div>
      </section>

      <section className="metric-grid">
        <article className="metric-card"><span>Billed</span><strong>{fmt(billed)}</strong><small>{bills.length} approved bills</small></article>
        <article className="metric-card"><span>Paid</span><strong>{fmt(paid)}</strong><small>Ties to the owner budget</small></article>
        <article className="metric-card"><span>Open</span><strong>{fmt(billed - paid)}</strong><small>Approved and not yet paid</small></article>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Bills</h2>
            <p>Allowance versus contract is shown on every line. Use the button to record or reverse a payment.</p>
          </div>
        </div>
        {bills.length === 0 ? (
          <Empty title="No approved bills yet" text="Approve an invoice on the Vendor Payments page and it will appear here." href="/payments" action="Open Vendor Payments" />
        ) : (
          <div className={c("tableWrap")}>
            <table className={c("table")}>
              <thead>
                <tr>
                  <th>Vendor</th>
                  <th>Bill</th>
                  <th>Basis</th>
                  <th className={c("num")}>Billed</th>
                  <th className={c("num")}>Paid</th>
                  <th className={c("num")}>Open</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {bills.map((b) => (
                  <tr key={b.id}>
                    <td>{dash(b.vendor)}</td>
                    <td><Link href={`/payments/invoices/${b.id}`}>{dash(b.invoiceNumber)}</Link></td>
                    <td>{basisOf(b.id, b.budgetLineId)}</td>
                    <td className={c("num")}>{fmt(b.due)}</td>
                    <td className={c("num")}>{fmt(b.paid)}</td>
                    <td className={c("num")}>{fmt(b.open)}</td>
                    <td>{b.open <= 0.005 && b.due > 0 ? "Paid" : b.paid > 0 ? "Partially paid" : "Unpaid"}</td>
                    <td>
                      {b.open > 0.005 && (
                        <form action={markInvoicePaid}>
                          <input type="hidden" name="invoice_id" value={b.id} />
                          <button className={c("button")} type="submit">Mark paid</button>
                        </form>
                      )}
                      {b.paid > 0 && (
                        <form action={markInvoiceUnpaid}>
                          <input type="hidden" name="invoice_id" value={b.id} />
                          <button className={c("button")} type="submit">Mark unpaid</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
