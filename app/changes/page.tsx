import Link from "next/link";
import { requireProject } from "@/lib/project";
import { loadBase, roomName, codeName } from "@/lib/queries/money";
import {
  approveChangeOrder, closeChangeOrder, createChangeOrder, priceChangeOrder, reopenChangeOrder,
} from "@/components/money/actions";
import { Area, Empty, Notice, Sel, Txt } from "@/components/money/Fields";
import { CHANGE_SOURCES, COST_IMPACTS, fmt, num } from "@/components/money/options";

const c = (n: string) => `changes-module__vmrsiq__${n}`;
const STATUSES = ["Potential", "Priced", "Approved", "Rejected", "Void"];

export default async function ChangesPage({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; msg?: string }>;
}) {
  const project = await requireProject();
  const sp = await searchParams;
  const base = await loadBase(project.id);
  const q = (sp.q ?? "").trim().toLowerCase();
  const status = STATUSES.includes(sp.status ?? "") ? (sp.status as string) : "All";

  const all = base.cos;
  const list = all.filter((co) => {
    if (status !== "All" && co.status !== status) return false;
    if (!q) return true;
    const hay = [co.title, co.requestedBy, co.sourceType, co.reason, co.scopeDescription, co.notes, String(co.changeNo)]
      .filter(Boolean).join(" ").toLowerCase();
    return hay.includes(q);
  });
  const lineOf = (id: string | null) => base.lines.find((l) => l.id === id);
  const approvedTotal = all.filter((co) => co.status === "Approved").reduce((s, co) => s + num(co.appliedAmount), 0);

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">CONTRACT CHANGE CONTROL</p>
          <h1>Change orders &amp; contract changes</h1>
          <p className="muted">Capture potential changes before they become silent cost, then reconcile pricing, allocations, approvals, commitments and schedule impact.</p>
        </div>
        <div className={c("toolbar")}>
          <Link className={c("linkButton")} href="/changes/export">Export change log CSV</Link>
        </div>
      </section>

      <Notice msg={sp.msg} />

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <h2>Change register</h2>
            <p>{list.length} of {all.length} potential and executed contract changes. {fmt(approvedTotal)} approved and applied to budget lines.</p>
          </div>
        </div>
        <form method="get" className={c("toolbar")}>
          <label>Search
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Change, requester, source, reason, scope, notes or CO #" />
          </label>
          <label>Status
            <select name="status" defaultValue={status}>
              <option value="All">All statuses</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <button className={c("linkButton")} type="submit">Apply</button>
        </form>

        {all.length === 0 ? (
          <Empty title="No changes captured yet" text="Create the first potential change below. Pricing and approval happen from the register." />
        ) : (
          <div className={c("tableWrap")}>
            <table className={c("table")}>
              <thead>
                <tr>
                  <th>No.</th><th>Change</th><th>Status</th><th>Source</th><th>Location / cost code</th>
                  <th>Accepted pricing</th><th>Budget allocation</th><th>Schedule</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.map((co) => {
                  const line = lineOf(co.budgetLineId);
                  return (
                    <tr key={co.id}>
                      <td>CO {co.changeNo}</td>
                      <td><strong>{co.title}</strong>{co.reason ? <div className="muted">{co.reason}</div> : null}</td>
                      <td>{co.status}</td>
                      <td>{co.sourceType}</td>
                      <td>{roomName(base, co.roomId)} · {codeName(base, co.costCodeId) ?? "Unassigned"}</td>
                      <td>{co.status === "Approved" || co.status === "Priced" ? fmt(num(co.amount)) : "Not priced"}</td>
                      <td>{line ? line.description : "Unassigned"}</td>
                      <td>{co.scheduleImpactDays !== null ? `${co.scheduleImpactDays} days` : "—"}{co.scheduleImpactNote ? <div className="muted">{co.scheduleImpactNote}</div> : null}</td>
                      <td>
                        {(co.status === "Potential" || co.status === "Priced") && (
                          <form action={priceChangeOrder} className={c("toolbar")}>
                            <input type="hidden" name="id" value={co.id} />
                            <input name="amount" type="number" step="0.01" placeholder="Price" defaultValue={co.amount ?? ""} />
                            <button className={c("linkButton")} type="submit">Save price</button>
                          </form>
                        )}
                        {co.status === "Priced" && (
                          <form action={approveChangeOrder}><input type="hidden" name="id" value={co.id} /><button className="small-button" type="submit">Approve</button></form>
                        )}
                        {co.status === "Approved" && (
                          <form action={reopenChangeOrder}><input type="hidden" name="id" value={co.id} /><button className="small-button" type="submit">Reopen</button></form>
                        )}
                        {(co.status === "Potential" || co.status === "Priced") && (
                          <form action={closeChangeOrder}><input type="hidden" name="id" value={co.id} /><input type="hidden" name="to" value="Rejected" /><button className="small-button" type="submit">Reject</button></form>
                        )}
                      </td>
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
            <h2>Create potential change event</h2>
            <p>Capture the issue first. Pricing and formal approval happen from the register above. An approved change adds its price to the budget line it is allocated to.</p>
          </div>
        </div>
        <form action={createChangeOrder} className={c("formGrid")}>
          <Txt name="title" label="Title" placeholder="e.g. Add structural support at stair opening" required />
          <Sel name="source_type" label="Source" options={CHANGE_SOURCES} value="Owner Request" />
          <Txt name="requested_by" label="Requested by" />
          <Sel name="cost_impact_status" label="Cost impact" options={COST_IMPACTS} value="Unknown" />
          <Txt name="requested_date" label="Requested date" type="date" />
          <Txt name="pricing_due_date" label="Pricing due" type="date" />
          <Txt name="decision_due_date" label="Decision due" type="date" />
          <Sel name="room_id" label="Room / area" blank="Project-wide / unassigned" options={base.rooms.map((r) => ({ value: r.id, label: roomName(base, r.id) }))} />
          <Sel name="cost_code_id" label="Cost code" blank="Unassigned" options={base.codes.map((k) => ({ value: k.id, label: `${k.code} · ${k.name}` }))} />
          <Sel name="budget_item_id" label="Budget line" blank="Unassigned" options={base.lines.map((l) => ({ value: l.id, label: `${l.lineNo ?? ""} · ${l.description}`.trim() }))} />
          <Txt name="schedule_impact_days" label="Schedule impact days" type="number" />
          <Txt name="schedule_impact_note" label="Schedule impact note" placeholder="Describe sequencing / critical-path effect if known" />
          <Txt name="reason" label="Reason" placeholder="Why is the change being considered?" />
          <Area name="scope_description" label="Scope description" placeholder="Describe changed work, exclusions, assumptions, drawings/details affected..." />
          <Area name="notes" label="Notes" />
          <div><button className="primary-button" type="submit">Create potential change</button></div>
        </form>
      </section>
    </>
  );
}
