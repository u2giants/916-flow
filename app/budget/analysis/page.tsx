import Link from "next/link";
import { requireProject } from "@/lib/project";
import { calcBudget, calcInvoices, loadBase, rollup, totals } from "@/lib/queries/money";
import { Empty } from "@/components/money/Fields";
import { fmt } from "@/components/money/options";

const c = (n: string) => `budget-module__88BePW__${n}`;

export default async function BudgetAnalysisPage() {
  const project = await requireProject();
  const base = await loadBase(project.id);
  const rows = calcBudget(base, calcInvoices(base));
  const t = totals(rows);

  const codeLabel = (k: string) => {
    const code = base.codes.find((x) => x.id === k);
    return code ? `${code.code} · ${code.name}` : "Unmapped";
  };
  const roomLabelOf = (k: string) => {
    if (k === "none") return "Project-wide";
    const r = base.rooms.find((x) => x.id === k);
    return r ? (r.code ? `${r.code} · ${r.name}` : r.name) : "Project-wide";
  };

  const byCode = rollup(rows, (r) => r.costCodeId ?? "none").sort((a, b) => a.key.localeCompare(b.key));
  const byRoom = rollup(rows, (r) => r.roomId ?? "none");
  const contingency = rows.filter((r) => r.active && (r.contingency !== 0 || r.bucket === "Contingency"));

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">BUDGET ANALYSIS</p>
          <h1>Budget Rollups</h1>
          <p className="muted">Cost-code, room and contingency views use the same live owner-budget ledger, so there are no duplicate spreadsheet totals.</p>
        </div>
        <div className={c("toolbar")}>
          <Link className={c("linkButton")} href="/budget">← Owner Budget</Link>
        </div>
      </section>

      {rows.length === 0 ? (
        <Empty title="No budget to analyse yet" text="Import the owner budget in Data Bridge or add budget lines on the Owner Budget page." />
      ) : (
        <>
          <section className={c("section")}>
            <div className={c("sectionHeader")}>
              <div>
                <h2>Budget by cost code</h2>
                <p>Every coded line rolls up to revised budget, commitments, forecast and variance.</p>
              </div>
              <span className="count-pill">{byCode.length} active codes</span>
            </div>
            <div className="table-wrap">
              <table className={c("register")}>
                <thead>
                  <tr>
                    <th>Cost Code</th>
                    <th className={c("num")}>Lines</th>
                    <th className={c("num")}>Revised</th>
                    <th className={c("num")}>Committed</th>
                    <th className={c("num")}>Paid</th>
                    <th className={c("num")}>Forecast</th>
                    <th className={c("num")}>Variance</th>
                  </tr>
                </thead>
                <tbody>
                  {byCode.map((g) => (
                    <tr key={g.key}>
                      <td>{codeLabel(g.key)}</td>
                      <td className={c("num")}>{g.lines}</td>
                      <td className={c("num")}>{fmt(g.revised)}</td>
                      <td className={c("num")}>{fmt(g.committed)}</td>
                      <td className={c("num")}>{fmt(g.paid)}</td>
                      <td className={c("num")}>{fmt(g.forecast)}</td>
                      <td className={c("num")}>{fmt(g.variance)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td><strong>Total</strong></td>
                    <td className={c("num")}>{t.count}</td>
                    <td className={c("num")}>{fmt(t.revised)}</td>
                    <td className={c("num")}>{fmt(t.committed)}</td>
                    <td className={c("num")}>{fmt(t.paid)}</td>
                    <td className={c("num")}>{fmt(t.forecast)}</td>
                    <td className={c("num")}>{fmt(t.variance)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className={c("section")}>
            <div className={c("sectionHeader")}>
              <div>
                <h2>Budget by room</h2>
                <p>Room-linked budget lines roll up by room. Project-wide lines stay unallocated until a room is assigned.</p>
              </div>
            </div>
            <div className={c("summaryGrid")}>
              {byRoom.map((g) => (
                <article className={c("summaryCard")} key={g.key}>
                  <span>{roomLabelOf(g.key)}</span>
                  <strong>{fmt(g.revised)}</strong>
                  <small>{g.lines} {g.lines === 1 ? "line" : "lines"} · Forecast {fmt(g.forecast)}</small>
                </article>
              ))}
            </div>
          </section>

          <section className={c("section")}>
            <div className={c("sectionHeader")}>
              <div>
                <h2>Contingency by category / line</h2>
                <p>Contingency can be carried as a project reserve or assigned directly to specific budget lines.</p>
              </div>
              <span className="count-pill">{fmt(t.contingency)} total</span>
            </div>
            {contingency.length === 0 ? (
              <p className={c("muted")}>No contingency is carried on any line.</p>
            ) : (
              <div className="table-wrap">
                <table className={c("register")}>
                  <thead>
                    <tr>
                      <th>Line</th>
                      <th>Bucket</th>
                      <th>Cost Code</th>
                      <th className={c("num")}>Budget</th>
                      <th className={c("num")}>Contingency</th>
                      <th className={c("num")}>Forecast</th>
                    </tr>
                  </thead>
                  <tbody>
                    {contingency.map((r) => (
                      <tr key={r.id}>
                        <td><Link href={`/budget/${r.id}`}>{r.description}</Link></td>
                        <td>{r.bucket}</td>
                        <td>{r.costCode}</td>
                        <td className={c("num")}>{fmt(r.revised)}</td>
                        <td className={c("num")}>{fmt(r.contingency)}</td>
                        <td className={c("num")}>{fmt(r.forecast)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}
