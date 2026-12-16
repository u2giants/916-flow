import Link from "next/link";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { loadBase } from "@/lib/queries/money";
import { createClientBilling, updateClientBilling } from "@/components/money/actions";
import { Area, Empty, Notice, Sel, Txt, dash } from "@/components/money/Fields";
import { CLIENT_KINDS, fmt, num } from "@/components/money/options";

const c = (n: string) => `billing-module__Nlsdbq__${n}`;

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const base = await loadBase(project.id);
  const db = await getDb();
  const estimates = await db.select({ id: schema.estimates.id, name: schema.estimates.name, revision: schema.estimates.revision })
    .from(schema.estimates).where(eq(schema.estimates.projectId, project.id));

  const docs = base.billings;
  const active = docs.filter((d) => d.kind === "Proposal" && d.state === "Approved");
  const balanceOf = (d: (typeof docs)[number]) => Math.max(num(d.amount) - num(d.receivedAmount), 0);

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">CONTRACTS &amp; CLIENT BILLING</p>
          <h1>Contracts &amp; client billing</h1>
          <p className="muted">Estimate → proposal → approved changes → invoices → receipts.</p>
        </div>
      </section>

      <Notice msg={sp.msg} />

      <section className={c("panel")}>
        <h2>Active contracts</h2>
        {active.length === 0 ? (
          <p>No accepted proposals yet. Issue a proposal and have its assigned client approve it to start billing.</p>
        ) : (
          <div className={c("table")}>
            {active.map((d) => (
              <div key={d.id}><strong>{dash(d.number)} · {d.title}</strong> — {fmt(num(d.amount))}</div>
            ))}
          </div>
        )}
      </section>

      <section className={c("panel")}>
        <h2>Document register</h2>
        {docs.length === 0 ? (
          <Empty title="No financial documents yet" text="Create a proposal or pay application below." href="/billing" action="Create a proposal" />
        ) : (
          <div className={c("scroll")}>
            <table className={c("table")}>
              <thead>
                <tr><th>Document</th><th>State</th><th>Amount</th><th>Due</th><th>Balance</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{dash(d.number)}</strong> {d.title}<div className="muted">{d.kind}{d.approverName ? ` · ${d.approverName}` : ""}</div></td>
                    <td>{d.state}</td>
                    <td>{fmt(num(d.amount))}</td>
                    <td>{dash(d.dueDate)}</td>
                    <td>{fmt(balanceOf(d))}</td>
                    <td>
                      {d.state === "Draft" && (
                        <form action={updateClientBilling}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="to" value="Issued" /><button className="small-button" type="submit">Issue</button></form>
                      )}
                      {d.state === "Issued" && (
                        <form action={updateClientBilling}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="to" value="Approved" /><button className="small-button" type="submit">Mark approved</button></form>
                      )}
                      {(d.state === "Issued" || d.state === "Approved") && (
                        <form action={updateClientBilling} className={c("actions")}>
                          <input type="hidden" name="id" value={d.id} />
                          <input type="hidden" name="to" value="Receipt" />
                          <input name="received_amount" type="number" step="0.01" placeholder="Receipt" />
                          <button className="small-button" type="submit">Record receipt</button>
                        </form>
                      )}
                      {d.state !== "Void" && d.state !== "Paid" && (
                        <form action={updateClientBilling}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="to" value="Void" /><button className="small-button" type="submit">Void</button></form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={c("panel")}>
        <h2>Create proposal</h2>
        <form action={createClientBilling} className={c("form")}>
          <Sel name="kind" label="Document type" options={CLIENT_KINDS} value="Proposal" />
          <Txt name="number" label="Number" />
          <Txt name="title" label="Title" placeholder="Proposal title" required />
          <Txt name="approver_name" label="Client approver" placeholder="Name of the approver" />
          <Sel name="estimate_id" label="Source estimate" blank="Start a blank draft"
            options={estimates.map((e) => ({ value: e.id, label: `${e.name}${e.revision ? ` (${e.revision})` : ""}` }))} />
          <Txt name="amount" label="Amount" type="number" step="0.01" />
          <Txt name="due_date" label="Due date" type="date" />
          <Area name="notes" label="Notes" />
          <p className="muted">Estimate conversion is a starting point. Review prices, margins and allowances before issuing.</p>
          <div><button className="primary-button" type="submit">Create editable draft</button></div>
        </form>
        <p>
          <Link href="/scope">Estimates</Link> · <Link href="/payments">Vendor invoices &amp; outgoing payments</Link> · <Link href="/changes">Budget change events</Link>
        </p>
      </section>
    </>
  );
}
