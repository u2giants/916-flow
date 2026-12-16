import Link from "next/link";
import { requireProject } from "@/lib/project";
import { getBudgetSummary } from "@/lib/queries/overview";
import { money, count } from "@/components/overview/format";

const c = (n: string) => `overview-module__qWlHGG__${n}`;

export default async function BudgetSummaryPage() {
  const project = await requireProject();
  const s = await getBudgetSummary(project.id);
  const empty = s.buckets.length === 0 && s.estimates.length === 0;

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">OWNER BUDGET SUMMARY</p>
        <h1>{project.name} Budget</h1>
        <p className="muted">What the whole project is expected to cost, what is paid, and what is left.</p>
        <div className="actions">
          <Link className="small-button" href="/budget">Owner budget</Link>
          <Link className="small-button" href="/scope">Scope &amp; estimates</Link>
          <Link className="small-button" href="/data">Data Bridge</Link>
        </div>
      </header>

      {empty && (
        <div className="empty-card">
          No budget yet. Import an owner budget or contractor estimate in <Link href="/data">Data Bridge</Link> to see the summary.
        </div>
      )}

      <section className={c("tags")}>
        <article className={c("kpi")}>
          <span className={c("subLabel")}>Owner forecast</span>
          <strong className={c("amt")}>{money(s.totals.forecast)}</strong>
          <span className={c("amtSub")}>{money(s.totals.revised)} revised budget</span>
        </article>
        <article className={c("kpi")}>
          <span className={c("subLabel")}>Allowances</span>
          <strong className={c("amt")}>{money(s.totals.allowance)}</strong>
          <span className={c("amtSub")}>Owner allowance lines</span>
        </article>
        <article className={c("kpi")}>
          <span className={c("subLabel")}>Finishes and selections</span>
          <strong className={c("amt")}>{money(s.finishAllowance)}</strong>
          <span className={c("amtSub")}>{count(s.finishesUnpriced)} items still to price</span>
        </article>
        <article className={c("kpi")}>
          <span className={c("subLabel")}>Paid to date</span>
          <strong className={c("amt")}>{money(s.paid)}</strong>
          <span className={c("amtSub")}>{count(s.paymentCount)} invoices with payments</span>
        </article>
      </section>

      <section className="panel">
        <h2>By budget bucket</h2>
        <div className="table-wrap">
          {s.buckets.length === 0 ? (
            <div className="empty-card">No budget lines.</div>
          ) : (
            <table>
              <thead><tr><th>Bucket</th><th>Lines</th><th>Original</th><th>Revised</th><th>Forecast</th><th>Allowance</th></tr></thead>
              <tbody>
                {s.buckets.map((b) => (
                  <tr key={b.name}>
                    <td>{b.name}</td><td>{count(b.lines)}</td><td>{money(b.original)}</td>
                    <td>{money(b.revised)}</td><td>{money(b.forecast)}</td><td>{money(b.allowance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <section className="panel">
        <h2>Contractor estimates</h2>
        <p className="muted">Working estimate. Construction figures are the contractor totals; finishes come from the owner selections and many items are not priced yet.</p>
        <div className="table-wrap">
          {s.estimates.length === 0 ? (
            <div className="empty-card">No contractor estimate yet. Import a GC estimate in <Link href="/data">Data Bridge</Link>.</div>
          ) : (
            <table>
              <thead><tr><th>Estimate</th><th>Revision</th><th>Status</th><th>Total</th></tr></thead>
              <tbody>
                {s.estimates.map((e) => (
                  <tr key={e.id}>
                    <td>{e.name}</td><td>{e.revision ?? "—"}</td><td>{e.status ?? "—"}</td><td>{money(e.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </>
  );
}
