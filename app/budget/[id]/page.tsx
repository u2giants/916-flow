import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProject } from "@/lib/project";
import { calcBudget, calcInvoices, loadBase, vendorName } from "@/lib/queries/money";
import { createCommitment } from "@/components/money/actions";
import { BudgetLineForm } from "@/components/money/BudgetLineForm";
import { Area, Notice, Sel, Txt, dash } from "@/components/money/Fields";
import { COMMITMENT_STATUSES, COMMITMENT_TYPES, UUID_RE, fmt, num } from "@/components/money/options";

const c = (n: string) => `budget-module__88BePW__${n}`;

export default async function BudgetLinePage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }>;
}) {
  const project = await requireProject();
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID_RE.test(id)) notFound();

  const base = await loadBase(project.id);
  const calcs = calcInvoices(base);
  const rows = calcBudget(base, calcs);
  const row = rows.find((r) => r.id === id);
  if (!row) notFound();
  const line = base.lines.find((l) => l.id === id)!;

  const commitments = base.commitments.filter((x) => x.budgetLineId === id);
  const changes = base.cos.filter((x) => x.budgetLineId === id);
  const invoiceList = calcs.filter((i) =>
    i.budgetLineId === id || base.invLines.some((l) => l.invoiceId === i.id && l.budgetLineId === id));

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">OWNER BUDGET LINE</p>
          <h1>{row.description}</h1>
          <p className="muted">{[row.bucket, row.pricingStatus, row.responsibility].filter(Boolean).join(" · ")}</p>
        </div>
        <div className={c("toolbar")}>
          <Link className={c("linkButton")} href="/budget">← Budget</Link>
        </div>
      </section>

      <Notice msg={sp.msg} />

      <section className="metric-grid">
        <article className="metric-card"><span>Original</span><strong>{fmt(row.original)}</strong><small>Owner budget</small></article>
        <article className="metric-card"><span>Revised</span><strong>{fmt(row.revised)}</strong><small>{fmt(row.approvedChanges)} approved changes</small></article>
        <article className="metric-card"><span>Forecast</span><strong>{fmt(row.forecast)}</strong><small>{row.forecastOverride === null ? "Automatic" : "Forecast override"}</small></article>
        <article className={`metric-card${row.variance < 0 ? " danger" : ""}`}><span>Variance</span><strong>{fmt(row.variance)}</strong><small>Revised minus forecast</small></article>
      </section>

      <section className={c("financialStrip")}>
        <div><span>Committed</span><strong>{fmt(row.committed)}</strong><small>{fmt(row.pendingCommitted)} pending</small></div>
        <div><span>Invoiced</span><strong>{fmt(row.invoiced)}</strong><small>Approved invoices only</small></div>
        <div><span>Paid</span><strong>{fmt(row.paid)}</strong><small>Payments allocated by invoice share</small></div>
        <div><span>Allowance</span><strong>{fmt(row.allowance)}</strong><small>Provisional</small></div>
        <div><span>Contingency</span><strong>{fmt(row.contingency)}</strong><small>Owner reserve on this line</small></div>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Budget line setup</h2>
            <p>Edit budget, coding, responsibility, room allocation and forecast basis.</p>
          </div>
        </div>
        <BudgetLineForm
          c={c}
          line={{
            id, lineNo: line.lineNo, description: line.description, bucket: line.budgetBucket, costClass: line.costClass,
            pricingStatus: line.pricingStatus, responsibility: line.responsibility, original: line.originalBudget,
            allowance: line.allowanceAmount, contingency: line.contingencyAmount, forecastOverride: line.forecastOverride,
            costCodeId: line.costCodeId, roomId: line.roomId, excludeFromConstruction: line.excludeFromConstruction ?? false,
            active: line.active, notes: line.notes,
          }}
          codes={base.codes}
          rooms={base.rooms}
        />
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Approved changes</h2>
            <p>Approved change orders increase the revised budget. Pending items remain visible without changing the baseline.</p>
          </div>
        </div>
        {changes.length === 0 ? (
          <p className={c("muted")}>No change orders on this line. Add one from <Link href="/changes">Change Orders</Link>.</p>
        ) : (
          <div className="table-wrap">
            <table className={c("register")}>
              <thead><tr><th>CO #</th><th>Change</th><th>Status</th><th className={c("num")}>Amount</th><th className={c("num")}>Applied</th></tr></thead>
              <tbody>
                {changes.map((co) => (
                  <tr key={co.id}>
                    <td>{co.changeNo}</td>
                    <td><Link href="/changes">{co.title}</Link></td>
                    <td>{co.status}</td>
                    <td className={c("num")}>{fmt(num(co.amount))}</td>
                    <td className={c("num")}>{fmt(num(co.appliedAmount))}</td>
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
            <h2>Commitments</h2>
            <p>Contracts, purchase orders and owner-direct commitments. Approved amounts roll into committed; pending amounts are shown separately.</p>
          </div>
        </div>
        {commitments.length > 0 && (
          <div className="table-wrap">
            <table className={c("register")}>
              <thead><tr><th>Type</th><th>Reference</th><th>Vendor</th><th>Status</th><th className={c("num")}>Amount</th></tr></thead>
              <tbody>
                {commitments.map((k) => (
                  <tr key={k.id}>
                    <td>{k.commitmentType}</td>
                    <td>{dash(k.reference)} {k.description ? <span className={c("muted")}>{k.description}</span> : null}</td>
                    <td>{dash(vendorName(base, k.vendorId))}</td>
                    <td>{k.status}</td>
                    <td className={c("num")}>{fmt(num(k.originalAmount) + num(k.approvedChangeAmount))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <form action={createCommitment} className={c("formGrid")}>
          <input type="hidden" name="budget_line_id" value={id} />
          <Sel name="commitment_type" label="Type" options={COMMITMENT_TYPES} />
          <Sel name="status" label="Status" options={COMMITMENT_STATUSES} />
          <Sel name="vendor_id" label="Vendor" blank="No vendor" options={base.vendors.map((v) => ({ value: v.id, label: v.name }))} />
          <Txt name="reference" label="Contract / PO #" placeholder="Contract / PO #" />
          <Txt name="description" label="Description" placeholder="Commitment description" />
          <Txt name="original_amount" label="Amount" type="number" step="0.01" />
          <Txt name="approved_change_amount" label="Changes" type="number" step="0.01" />
          <Txt name="commitment_date" label="Date" type="date" />
          <Area name="notes" label="Notes" />
          <div><button className={c("linkButton")} type="submit">Add commitment</button></div>
        </form>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Invoices on this line</h2>
            <p>Approved invoices roll into invoiced cost; received and draft invoices remain visible without becoming actual cost.</p>
          </div>
        </div>
        {invoiceList.length === 0 ? (
          <p className={c("muted")}>No invoices are allocated to this line yet.</p>
        ) : (
          <div className="table-wrap">
            <table className={c("register")}>
              <thead><tr><th>Invoice</th><th>Vendor</th><th>Status</th><th>Approval</th><th className={c("num")}>Current due</th><th className={c("num")}>Open</th></tr></thead>
              <tbody>
                {invoiceList.map((i) => (
                  <tr key={i.id}>
                    <td><Link href={`/payments/invoices/${i.id}`}>{dash(i.invoiceNumber)}</Link></td>
                    <td>{dash(i.vendor)}</td>
                    <td>{i.status}</td>
                    <td>{i.approvalStatus}</td>
                    <td className={c("num")}>{fmt(i.due)}</td>
                    <td className={c("num")}>{fmt(i.open)}</td>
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
