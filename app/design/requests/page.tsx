import Link from "next/link";
import { requireProject } from "@/lib/project";
import { listChoices, listRequests, listRooms, roomLabel } from "@/lib/queries/design2";
import { addRequest, setRequestState } from "@/lib/queries/design2-actions";
import { EmptyCard, PageHead } from "@/components/design2/ui";

const KINDS = [
  ["Change an existing finish", "Change a finish"], ["Add a new finish / zone", "Add finish / zone"],
  ["Get a budget / price", "Get a price"], ["Clarify GC / contract scope", "Clarify GC scope"],
];
const STATES = [
  ["requested", "Requested"], ["pricing", "Pricing"], ["ready_to_review", "Ready to review"], ["approved", "Approved"],
  ["formal_change", "Formal change"], ["not_approved", "Not approved"], ["cancelled", "Cancelled"],
];
const STATE_LABEL = Object.fromEntries(STATES);
const KIND_LABEL = Object.fromEntries(KINDS);

type Sp = { q?: string; kind?: string; state?: string; room?: string };

export default async function RequestsPage({ searchParams }: { searchParams: Promise<Sp> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const [rows, rooms, choices] = await Promise.all([
    listRequests(project.id, sp), listRooms(project.id), listChoices(project.id),
  ]);

  return (
    <>
      <PageHead eyebrow="Finish & pricing requests" title="Changes, prices, and scope questions."
        actions={<Link className="small-button" href="/design">Back home</Link>}>
        A request records the change or question. It does not change the choice or the contract by itself.
      </PageHead>

      <section className="panel" id="new-request">
        <h2>What do we need?</h2>
        <details>
          <summary>Add request</summary>
          <form action={addRequest} className="wizardGrid">
            <label>Request type
              <select name="request_kind" defaultValue={KINDS[0][0]}>
                {KINDS.map(([v, l]) => <option key={v} value={v}>{v}</option>)}
              </select>
            </label>
            <label>What do you need?<input name="title" placeholder="Change dinette flooring from wood to stone" required /></label>
            <label>Room
              <select name="room_id" defaultValue="">
                <option value="">Choose room</option>
                {rooms.map((r) => <option key={r.id} value={r.id}>{roomLabel(r)}</option>)}
              </select>
            </label>
            <label>Existing choice
              <select name="choice_group_id" defaultValue="">
                <option value="">No existing choice</option>
                {choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label>Current finish<input name="current_finish" /></label>
            <label>Requested finish<input name="requested_finish" /></label>
            <label>Zone / area<input name="zone_label" placeholder="Dinette floor, fireplace wall…" /></label>
            <label>Send to
              <select name="requested_from" defaultValue="GC">
                <option value="GC">GC</option><option value="Vendor">Vendor</option><option value="Designer">Designer</option>
                <option value="Architect">Architect</option><option value="Owner">Owner / us</option>
              </select>
            </label>
            <label>Details<textarea name="request_detail" placeholder="What should be included, assumptions, dimensions to confirm, or what we want priced…" /></label>
            <label><input type="checkbox" name="request_budget" /> Get a price / budget</label>
            <label>Pricing basis
              <select name="pricing_basis" defaultValue="Full cost">
                <option>Full cost</option><option>Difference from GC contract</option><option>Check against allowance</option>
                <option>Credit only</option><option>No pricing needed</option>
              </select>
            </label>
            <div><button className="primary-button" type="submit">Add request</button></div>
          </form>
        </details>
        <p className="muted">A missing price is not $0. Unknown pricing stays blank until a response confirms it.</p>
      </section>

      <section className="panel">
        <h2>{rows.length} shown</h2>
        <form className="wizardGrid" method="get">
          <label>Type
            <select name="kind" defaultValue={sp.kind ?? "all"}>
              <option value="all">All</option>
              {KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label>Status
            <select name="state" defaultValue={sp.state ?? "all"}>
              <option value="all">All</option>
              {STATES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label>Room
            <select name="room" defaultValue={sp.room ?? "all"}>
              <option value="all">All rooms</option>
              {rooms.map((r) => <option key={r.id} value={r.id}>{roomLabel(r)}</option>)}
            </select>
          </label>
          <label>Search<input name="q" defaultValue={sp.q ?? ""} placeholder="Stone, allowance, vanity…" /></label>
          <div><button className="small-button" type="submit">Apply</button></div>
        </form>
      </section>

      {rows.length === 0 ? (
        <EmptyCard title="No requests match this view.">Add a request above when a room needs a change, a price or a scope answer.</EmptyCard>
      ) : (
        <section className="panel">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Request</th><th>Room</th><th>Type</th><th>Sent to</th><th>Pricing</th><th>Status</th><th>Change status</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.title}</strong>
                      {r.requestedFinish ? <div className="muted">{r.currentFinish ? `${r.currentFinish} → ` : ""}{r.requestedFinish}</div> : null}
                      {r.detail ? <div className="muted">{r.detail}</div> : null}
                    </td>
                    <td>{r.room ? roomLabel(r.room) : "Unassigned"}</td>
                    <td>{KIND_LABEL[r.kind] ?? r.kind}</td>
                    <td>{r.requestedFrom}</td>
                    <td>{r.requestBudget ? `${r.pricingBasis ?? "Basis not set"} · price not yet entered` : "No pricing requested"}</td>
                    <td>{STATE_LABEL[r.state] ?? r.state}</td>
                    <td>
                      <form action={setRequestState}>
                        <input type="hidden" name="request_id" value={r.id} />
                        <select name="state" defaultValue={r.state}>
                          {STATES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>{" "}
                        <button className="small-button" type="submit">Save</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
