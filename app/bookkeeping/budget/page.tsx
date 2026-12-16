import Link from "next/link";
import { requireProject } from "@/lib/project";
import { calcBudget, calcInvoices, loadBase, totals } from "@/lib/queries/money";
import { Empty } from "@/components/money/Fields";
import { fmt } from "@/components/money/options";

const c = (n: string) => `bookkeeping-module__33zpwa__${n}`;

export default async function BookkeepingBudgetPage() {
  const project = await requireProject();
  const base = await loadBase(project.id);
  const rows = calcBudget(base, calcInvoices(base));
  const t = totals(rows);

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">BOOKKEEPING · REVIEW</p>
          <h1>Budget (read only)</h1>
          <p className="muted">A faithful copy of the owner budget for review. Nothing here can be edited. Allowance versus contract is shown on every line.</p>
        </div>
        <div className={c("toolbar")}>
          <Link className={c("linkButton")} href="/bookkeeping">← Back to bills</Link>
        </div>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Budget lines</h2>
            <p>{t.count} active lines. Allowance lines are provisional; contract lines are under commitment.</p>
          </div>
        </div>
        {rows.length === 0 ? (
          <Empty title="No budget lines yet" text="Load the owner budget in Data Bridge to review it here." />
        ) : (
          <div className={c("tableWrap")}>
            <table className={c("table")}>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Line</th>
                  <th>Cost code</th>
                  <th>Room</th>
                  <th>Basis</th>
                  <th className={c("num")}>Revised</th>
                  <th className={c("num")}>Committed</th>
                  <th className={c("num")}>Invoiced</th>
                  <th className={c("num")}>Paid</th>
                </tr>
              </thead>
              <tbody>
                {rows.filter((r) => r.active).map((r) => (
                  <tr key={r.id}>
                    <td>{r.lineNo ?? "—"}</td>
                    <td>{r.description}</td>
                    <td>{r.costCode}</td>
                    <td>{r.room}</td>
                    <td>{r.pricingStatus === "Allowance" ? "Allowance" : "Contract"}</td>
                    <td className={c("num")}>{fmt(r.revised)}</td>
                    <td className={c("num")}>{fmt(r.committed)}</td>
                    <td className={c("num")}>{fmt(r.invoiced)}</td>
                    <td className={c("num")}>{fmt(r.paid)}</td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={5}><strong>Total</strong></td>
                  <td className={c("num")}>{fmt(t.revised)}</td>
                  <td className={c("num")}>{fmt(t.committed)}</td>
                  <td className={c("num")}>{fmt(t.invoiced)}</td>
                  <td className={c("num")}>{fmt(t.paid)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
