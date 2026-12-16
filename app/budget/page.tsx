import Link from "next/link";
import { requireProject } from "@/lib/project";
import { calcBudget, calcInvoices, loadBase, rollup, totals } from "@/lib/queries/money";
import { BudgetLineForm } from "@/components/money/BudgetLineForm";
import { Empty, Notice } from "@/components/money/Fields";
import { fmt, num, pct } from "@/components/money/options";

const c = (n: string) => `budget-module__88BePW__${n}`;

export default async function BudgetPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const base = await loadBase(project.id);
  const rows = calcBudget(base, calcInvoices(base));
  const t = totals(rows);
  const pendingChanges = base.cos.filter((x) => x.status === "Priced").reduce((s, x) => s + num(x.amount), 0);
  const buckets = rollup(rows, (r) => r.bucket);
  const invoicedPct = t.forecast ? (t.invoiced / t.forecast) * 100 : 0;

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">OWNER FINANCIAL CONTROL</p>
          <h1>Owner Budget Engine</h1>
          <p className="muted">GC proposal + owner-direct costs + soft costs + finishes + contingency + changes = the all-in working forecast. Zero-dollar unpriced lines are deliberate exposures, not missing data.</p>
        </div>
        <div className={c("toolbar")}>
          <Link className={c("linkButton")} href="/scope">Scope baseline</Link>
          <Link className={c("linkButton")} href="/budget/analysis">Budget analysis</Link>
        </div>
      </section>

      <Notice msg={sp.msg} />

      <section className={c("versionBar")}>
        <div>
          <span className={c("kicker")}>CURRENT OWNER BUDGET</span>
          <strong>Owner Working Forecast</strong>
          <small>{t.count} active lines · Working</small>
        </div>
      </section>

      <section className="metric-grid">
        <article className="metric-card">
          <span>Original Owner Budget</span>
          <strong>{fmt(t.original)}</strong>
          <small>Current version starting budget</small>
        </article>
        <article className="metric-card">
          <span>Revised Budget</span>
          <strong>{fmt(t.revised)}</strong>
          <small>{fmt(pendingChanges)} pending changes not yet included</small>
        </article>
        <article className="metric-card danger">
          <span>Unpriced Exposures</span>
          <strong>{t.unpriced}</strong>
          <small>Visible at $0 until verified and priced</small>
        </article>
        <article className="metric-card">
          <span>Forecast Final Cost</span>
          <strong>{fmt(t.forecast)}</strong>
          <small>Automatic unless a line forecast override is entered</small>
        </article>
      </section>

      <section className={c("financialStrip")}>
        <div>
          <span>Committed</span>
          <strong>{fmt(t.committed)}</strong>
          <small>{fmt(t.pendingCommitted)} pending</small>
        </div>
        <div>
          <span>Invoiced</span>
          <strong>{fmt(t.invoiced)}</strong>
          <small>{pct(invoicedPct)} of forecast</small>
        </div>
        <div>
          <span>Paid</span>
          <strong>{fmt(t.paid)}</strong>
          <small>{fmt(t.forecastToComplete)} forecast to complete</small>
        </div>
        <div>
          <span>Variance</span>
          <strong className={t.variance < 0 ? c("negative") : undefined}>{fmt(t.variance)}</strong>
          <small>Revised budget minus forecast final cost</small>
        </div>
        <div>
          <span>Allowances</span>
          <strong>{fmt(t.allowance)}</strong>
          <small>Provisional amounts requiring reconciliation</small>
        </div>
        <div>
          <span>Contingency</span>
          <strong>{fmt(t.contingency)}</strong>
          <small>Owner reserve currently carried in the ledger</small>
        </div>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>All-in budget by source / bucket</h2>
            <p>The GC proposal is a source bucket, not the final owner budget. Owner-direct, finishes, soft costs, FF&amp;E and contingency remain separately visible.</p>
          </div>
          <span className="count-pill">{t.count} lines</span>
        </div>
        {buckets.length === 0 ? (
          <Empty title="No budget lines yet" text="Import the owner budget from Data Bridge, or add a budget line below." />
        ) : (
          <div className={c("summaryGrid")}>
            {buckets.map((b) => (
              <article className={c("summaryCard")} key={b.key}>
                <span>{b.key}</span>
                <strong>{fmt(b.forecast)}</strong>
                <small>{b.lines} {b.lines === 1 ? "line" : "lines"} · Forecast {fmt(b.forecast)}</small>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Budget line register</h2>
            <p>Every line can carry cost code, room, pricing status, responsibility, allowance/contingency and a forecast override.</p>
          </div>
          <span className="count-pill">{t.unpriced} unpriced</span>
        </div>
        {rows.length > 0 && (
          <div className="table-wrap">
            <table className={c("register")}>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Budget Line</th>
                  <th>Cost Code</th>
                  <th>Room</th>
                  <th>Bucket</th>
                  <th>Status</th>
                  <th>Resp.</th>
                  <th className={c("num")}>Original</th>
                  <th className={c("num")}>Revised</th>
                  <th className={c("num")}>Committed</th>
                  <th className={c("num")}>Forecast</th>
                  <th className={c("num")}>Variance</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={r.pricingStatus === "Unpriced" ? c("unpricedRow") : ""}>
                    <td>{r.lineNo ?? "—"}</td>
                    <td>
                      <Link href={`/budget/${r.id}`}><strong>{r.description}</strong></Link>
                      {!r.active && <div className={c("muted")}>Inactive</div>}
                    </td>
                    <td>{r.costCode}</td>
                    <td>{r.room}</td>
                    <td>{r.bucket}</td>
                    <td>{r.pricingStatus}</td>
                    <td>{r.responsibility ?? "—"}</td>
                    <td className={c("num")}>{fmt(r.original)}</td>
                    <td className={c("num")}>{fmt(r.revised)}</td>
                    <td className={c("num")}>{fmt(r.committed)}</td>
                    <td className={c("num")}>{fmt(r.forecast)}</td>
                    <td className={c("num")}>{fmt(r.variance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rows.length === 0 && <Empty title="The budget is empty" text="Load the owner budget workbook in Data Bridge, or add the first line below." />}
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Add owner budget line</h2>
            <p>Use this for a real cost item that is not already represented. Keep unknown amounts at $0 and mark Unpriced rather than guessing.</p>
          </div>
        </div>
        <BudgetLineForm
          c={c}
          codes={base.codes}
          rooms={base.rooms}
        />
      </section>
    </>
  );
}
