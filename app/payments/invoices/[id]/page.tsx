import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { calcInvoices, loadBase, codeName, roomName } from "@/lib/queries/money";
import {
  addInvoiceLine, addLienWaiver, deleteInvoiceLine, recordInvoiceDecision, recordInvoicePayment,
  setLienWaiverStatus, setPaymentStatus, updateInvoice,
} from "@/components/money/actions";
import { Area, Notice, Sel, Txt, dash } from "@/components/money/Fields";
import {
  APPROVAL_STAGES, INVOICE_STATUSES, INVOICE_TYPES, LIEN_WAIVER_STATUSES, PAYMENT_STATUSES, UUID_RE,
  WAIVER_STATUSES, WAIVER_TYPES, fmt, num,
} from "@/components/money/options";

const c = (n: string) => `payments-module__1AjZGW__${n}`;

export default async function InvoicePage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }>;
}) {
  const project = await requireProject();
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID_RE.test(id)) notFound();

  const base = await loadBase(project.id);
  const calcs = calcInvoices(base);
  const inv = calcs.find((i) => i.id === id);
  if (!inv) notFound();
  const header = base.invs.find((i) => i.id === id)!;
  const lines = base.invLines.filter((l) => l.invoiceId === id);
  const payments = base.pays.filter((p) => p.invoiceId === id);

  const db = await getDb();
  const approvals = await db.select().from(schema.invoiceApprovals)
    .where(eq(schema.invoiceApprovals.invoiceId, id)).orderBy(schema.invoiceApprovals.createdAt);
  const waivers = await db.select().from(schema.lienWaivers)
    .where(eq(schema.lienWaivers.invoiceId, id)).orderBy(schema.lienWaivers.createdAt);

  const budgetOptions = base.lines.map((l) => ({ value: l.id, label: `${l.lineNo ?? ""} · ${l.description}`.trim() }));
  const codeOptions = base.codes.map((k) => ({ value: k.id, label: `${k.code} · ${k.name}` }));
  const roomOptions = base.rooms.map((r) => ({ value: r.id, label: r.code ? `${r.code} · ${r.name}` : r.name }));
  const vendorOptions = base.vendors.map((v) => ({ value: v.id, label: v.name }));
  const commitmentOptions = base.commitments.map((k) => ({ value: k.id, label: `${k.reference ?? k.commitmentType} · ${k.description ?? ""}`.trim() }));
  const approved = inv.isApproved;
  const voided = header.status === "Void";

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">INVOICE CONTROL</p>
          <h1>{dash(inv.invoiceNumber)}</h1>
          <p className="muted">{[inv.vendor ?? "Unassigned vendor", inv.invoiceType, header.status].join(" · ")}</p>
        </div>
        <div className={c("actions")}>
          <Link className="small-button" href="/payments">← Invoice register</Link>
        </div>
      </section>

      <Notice msg={sp.msg} />

      <section className={c("cards")}>
        <article className={c("card")}><span>Gross</span><strong>{fmt(inv.gross)}</strong></article>
        <article className={c("card")}><span>Stored materials</span><strong>{fmt(inv.stored)}</strong></article>
        <article className={c("card")}><span>Retainage</span><strong>{fmt(inv.retainage)}</strong></article>
        <article className={c("card")}><span>Current due</span><strong>{fmt(inv.due)}</strong><small>Work + stored − retainage</small></article>
        <article className={c("card")}><span>Paid</span><strong>{fmt(inv.paid)}</strong></article>
        <article className={c("card")}><span>Open</span><strong>{fmt(inv.open)}</strong><small>{inv.approvalStatus}</small></article>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Invoice header &amp; contract match</h2>
            <p>Match the bill to the correct vendor, contract or commitment, and billing period before approval.</p>
          </div>
        </div>
        <form action={updateInvoice} className={c("formGrid")}>
          <input type="hidden" name="id" value={id} />
          <Sel name="invoice_type" label="Type" options={INVOICE_TYPES} value={header.invoiceType} />
          <Txt name="invoice_number" label="Invoice number" value={header.invoiceNumber} />
          <Txt name="invoice_date" label="Invoice date" type="date" value={header.invoiceDate} />
          <Txt name="received_date" label="Received" type="date" value={header.receivedDate} />
          <Txt name="due_date" label="Due date" type="date" value={header.dueDate} />
          <Sel name="status" label="Status" options={INVOICE_STATUSES} value={header.status} />
          <Sel name="lien_waiver_status" label="Lien waiver" options={LIEN_WAIVER_STATUSES} value={header.lienWaiverStatus} />
          <Sel name="vendor_id" label="Vendor" blank="Unassigned" options={vendorOptions} value={header.vendorId} />
          <Sel name="commitment_id" label="Commitment" blank="Unmatched" options={commitmentOptions} value={header.commitmentId} />
          <Sel name="budget_line_id" label="Primary budget line" blank="Use line allocations" options={budgetOptions} value={header.budgetLineId} />
          <Txt name="billing_period_start" label="Billing start" type="date" value={header.billingPeriodStart} />
          <Txt name="billing_period_end" label="Billing end" type="date" value={header.billingPeriodEnd} />
          <Txt name="prior_payments_claimed" label="Prior payments claimed" type="number" step="0.01" value={header.priorPaymentsClaimed} />
          <Txt name="amount" label="Gross amount" type="number" step="0.01" value={header.amount} placeholder="Manual until allocation lines are added" />
          <Txt name="stored_materials_amount" label="Stored materials" type="number" step="0.01" value={header.storedMaterials} />
          <Txt name="retainage_amount" label="Retainage" type="number" step="0.01" value={header.retainageAmount} />
          <Txt name="description" label="Description" value={header.description} />
          <Area name="notes" label="Notes" value={header.notes} />
          <div><button className="primary-button" type="submit">Save invoice header</button></div>
        </form>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Progress billing &amp; invoice allocations</h2>
            <p>Allocate each billed line to budget, cost code and room. Current due = current work + stored materials − retainage.</p>
          </div>
          <span className="count-pill">{lines.length} lines</span>
        </div>
        {lines.length > 0 && (
          <div className={c("tableWrap")}>
            <table className={c("table")}>
              <thead>
                <tr>
                  <th>#</th><th>Description</th><th>Budget line</th><th>Cost code</th><th>Room</th>
                  <th className={c("money")}>Current work</th><th className={c("money")}>Stored</th>
                  <th className={c("money")}>Retainage</th><th className={c("money")}>Current due</th><th></th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => {
                  const bl = base.lines.find((x) => x.id === l.budgetLineId);
                  const due = num(l.currentWork) + num(l.storedMaterials) - num(l.retainageAmount);
                  return (
                    <tr key={l.id}>
                      <td>{l.lineNo ?? "—"}</td>
                      <td>{dash(l.description)}</td>
                      <td>{bl ? bl.description : "Unallocated"}</td>
                      <td>{codeName(base, l.costCodeId) ?? "Unassigned"}</td>
                      <td>{roomName(base, l.roomId)}</td>
                      <td className={c("money")}>{fmt(num(l.currentWork))}</td>
                      <td className={c("money")}>{fmt(num(l.storedMaterials))}</td>
                      <td className={c("money")}>{fmt(num(l.retainageAmount))}</td>
                      <td className={c("money")}>{fmt(due)}</td>
                      <td>
                        <form action={deleteInvoiceLine}>
                          <input type="hidden" name="id" value={l.id} />
                          <button className={c("linkButton")} type="submit">Remove</button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!voided && (
          <form action={addInvoiceLine} className={c("formGrid")}>
            <input type="hidden" name="invoice_id" value={id} />
            <Txt name="description" label="Description" placeholder="Work billed this period" />
            <Sel name="budget_item_id" label="Budget line" blank="Unallocated" options={budgetOptions} />
            <Sel name="cost_code_id" label="Cost code" blank="Unassigned" options={codeOptions} />
            <Sel name="room_id" label="Room" blank="Project-wide" options={roomOptions} />
            <Txt name="scheduled_value" label="Scheduled value" type="number" step="0.01" />
            <Txt name="prior_work_amount" label="Prior work" type="number" step="0.01" />
            <Txt name="current_work" label="Current work" type="number" step="0.01" />
            <Txt name="stored_materials_amount" label="Stored materials" type="number" step="0.01" />
            <Txt name="retainage_percent" label="Retainage %" type="number" step="0.01" />
            <Txt name="retainage_amount" label="Retainage amount" type="number" step="0.01" placeholder="Auto from % if blank" />
            <Area name="notes" label="Notes" />
            <div><button className={c("linkButton")} type="submit">Add allocation line</button></div>
          </form>
        )}
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Approval trail</h2>
            <p>Owner approval and rejection are kept as an audit record.</p>
          </div>
        </div>
        {approvals.length === 0 ? (
          <p className={c("muted")}>No approval decisions yet.</p>
        ) : (
          <ul className={c("list")}>
            {approvals.map((a) => (
              <li key={a.id}>{a.stage} · {a.decision}{a.comments ? ` — ${a.comments}` : ""}</li>
            ))}
          </ul>
        )}
        {!voided && (
          <form action={recordInvoiceDecision} className={c("formGrid")}>
            <input type="hidden" name="invoice_id" value={id} />
            <Sel name="stage" label="Stage" options={APPROVAL_STAGES} />
            <Sel name="decision" label="Decision" options={["Approve", "Reject"]} />
            <Area name="comments" label="Comments" placeholder="Approval conditions / rejection reason" />
            <div><button className={c("linkButton")} type="submit">Record decision</button></div>
          </form>
        )}
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Lien waivers</h2>
            <p>Track conditional and unconditional progress and final waivers.</p>
          </div>
        </div>
        {waivers.length > 0 && (
          <div className={c("tableWrap")}>
            <table className={c("table")}>
              <thead><tr><th>Type</th><th>Through</th><th className={c("money")}>Amount</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {waivers.map((w) => (
                  <tr key={w.id}>
                    <td>{w.waiverType}</td>
                    <td>{dash(w.throughDate)}</td>
                    <td className={c("money")}>{fmt(num(w.amount))}</td>
                    <td>
                      <form action={setLienWaiverStatus} className={c("toolbar")}>
                        <input type="hidden" name="id" value={w.id} />
                        <select name="status" defaultValue={w.status}>
                          {WAIVER_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <button className={c("linkButton")} type="submit">Save</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <form action={addLienWaiver} className={c("formGrid")}>
          <input type="hidden" name="invoice_id" value={id} />
          <Sel name="waiver_type" label="Waiver type" options={WAIVER_TYPES} />
          <Sel name="status" label="Status" options={WAIVER_STATUSES} />
          <Txt name="through_date" label="Through date" type="date" />
          <Txt name="amount" label="Amount" type="number" step="0.01" />
          <Area name="notes" label="Notes" />
          <div><button className={c("linkButton")} type="submit">Add waiver record</button></div>
        </form>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Payments</h2>
            <p>{approved ? "Amounts are allocated back to the invoice's budget lines." : "Payment cannot be recorded until the invoice is approved."}</p>
          </div>
        </div>
        {payments.length > 0 && (
          <div className={c("tableWrap")}>
            <table className={c("table")}>
              <thead><tr><th>Date</th><th>Method</th><th>Reference</th><th>Status</th><th>Cleared</th><th className={c("money")}>Amount</th><th>Update</th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td>{dash(p.paymentDate)}</td>
                    <td>{dash(p.paymentMethod)}</td>
                    <td>{dash(p.reference)}</td>
                    <td>{p.status}</td>
                    <td>{dash(p.clearedDate)}</td>
                    <td className={c("money")}>{fmt(num(p.amount))}</td>
                    <td>
                      <form action={setPaymentStatus} className={c("toolbar")}>
                        <input type="hidden" name="id" value={p.id} />
                        <select name="status" defaultValue={p.status}>
                          {PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <input name="payment_date" type="date" defaultValue={p.paymentDate ?? ""} aria-label="Payment date" title="Payment date" />
                        <input name="cleared_date" type="date" defaultValue={p.clearedDate ?? ""} aria-label="Cleared date" title="Cleared date" />
                        <button className={c("linkButton")} type="submit">Save</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {approved && !voided && (
          <form action={recordInvoicePayment} className={c("formGrid")}>
            <input type="hidden" name="invoice_id" value={id} />
            <Txt name="payment_date" label="Payment date" type="date" />
            <Txt name="amount" label="Amount" type="number" step="0.01" placeholder={`Up to ${fmt(inv.open)}`} />
            <Txt name="payment_method" label="Method" placeholder="Check / ACH / wire" />
            <Txt name="reference" label="Reference" placeholder="Check # / ACH ref" />
            <Sel name="status" label="Status" options={["Issued", "Cleared"]} />
            <Area name="notes" label="Notes" />
            <div><button className={c("linkButton")} type="submit">Record payment</button></div>
          </form>
        )}
      </section>
    </>
  );
}
