import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { buildLookups, fmtDate, fmtMoney } from "@/lib/queries/build";
import { Empty, NoneOpts, Opts } from "@/components/build/ui";
import { addRfq, addRfqRecipient, updateRfqRecipient, updateRfqStatus } from "@/components/build/actions";

const RFQ_STATUSES = ["Draft", "Issued", "Responded", "Closed"];
const RECIPIENT_STATUSES = ["Planned", "Sent", "Responded", "Declined"];

export default async function RfqsPage() {
  const p = await requireProject();
  const db = await getDb();
  const pid = p.id;
  const [lk, rfqs, items, recipients] = await Promise.all([
    buildLookups(pid),
    db.select().from(schema.rfqs).where(eq(schema.rfqs.projectId, pid)).orderBy(desc(schema.rfqs.createdAt)),
    db.select().from(schema.rfqItems).where(eq(schema.rfqItems.projectId, pid)),
    db.select().from(schema.rfqRecipients).where(eq(schema.rfqRecipients.projectId, pid)),
  ]);
  const vendorName = new Map(lk.vendors.map((v) => [v.id, v.name]));
  const vendorOpts = lk.vendors.map((v) => ({ id: v.id, label: v.name }));

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">PROCUREMENT · RFQS</p>
          <h1>RFQs &amp; vendor pricing</h1>
          <p className="muted">Request live pricing for estimate lines while preserving the owner estimate. Vendor responses are recorded per recipient; they never rewrite the estimate.</p>
        </div>
        <div>
          <Link className="small-button" href="/bids">External portals</Link>{" "}
          <Link className="small-button" href="/scope">Open estimates</Link>
        </div>
      </header>

      <section className="panel">
        <div className="panel-title"><div><h2>RFQ register</h2>
          <p className="muted">RFQs are snapshots. Each recipient’s response is kept on its own line.</p></div></div>
        {rfqs.length === 0 ? <Empty>No RFQs yet. Create one below.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>RFQ</th><th>Status</th><th>Due</th><th>Items</th><th>Recipients</th><th>Responded</th><th>Latest response</th></tr></thead>
            <tbody>{rfqs.map((r) => {
              const rec = recipients.filter((x) => x.rfqId === r.id);
              const responded = rec.filter((x) => x.status === "Responded");
              const latest = responded.sort((a, b) => (b.respondedAt?.getTime() ?? 0) - (a.respondedAt?.getTime() ?? 0))[0];
              return (
                <tr key={r.id}>
                  <td>{r.rfqNo} · {r.title}</td>
                  <td>
                    <form action={updateRfqStatus}>
                      <input type="hidden" name="id" value={r.id} />
                      <select name="status" defaultValue={r.status}><Opts items={RFQ_STATUSES} /></select>
                      <button className="small-button" type="submit">Save</button>
                    </form>
                  </td>
                  <td>{fmtDate(r.dueDate)}</td>
                  <td>{items.filter((i) => i.rfqId === r.id).length}</td>
                  <td>{rec.length}</td>
                  <td>{responded.length}</td>
                  <td>{latest ? `${vendorName.get(latest.vendorId) ?? "Vendor"} · ${fmtMoney(latest.responseAmount)}` : "—"}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </section>

      {rfqs.map((r) => {
        const rec = recipients.filter((x) => x.rfqId === r.id);
        return (
          <section className="panel" key={`rec-${r.id}`}>
            <div className="panel-title"><div><h2>{r.rfqNo} recipients</h2></div></div>
            {rec.length === 0 ? <p className="muted">No recipients yet.</p> : rec.map((x) => (
              <form key={x.id} action={updateRfqRecipient} className="form-grid">
                <input type="hidden" name="id" value={x.id} />
                <strong>{vendorName.get(x.vendorId) ?? "Vendor"}</strong>
                <select name="status" defaultValue={x.status}><Opts items={RECIPIENT_STATUSES} /></select>
                <input name="response_amount" defaultValue={x.responseAmount ?? ""} placeholder="Response amount" />
                <button className="small-button" type="submit">Save</button>
              </form>
            ))}
            <form action={addRfqRecipient} className="form-grid">
              <input type="hidden" name="rfq_id" value={r.id} />
              <label><span>Vendor</span><select name="vendor_id" required><NoneOpts items={vendorOpts} noneLabel="Select vendor" /></select></label>
              <label><span>Status</span><select name="status" defaultValue="Planned"><Opts items={RECIPIENT_STATUSES} /></select></label>
              <div><button className="small-button" type="submit">Add recipient</button></div>
            </form>
          </section>
        );
      })}

      <section className="panel">
        <div className="panel-title"><div><h2>New RFQ</h2></div></div>
        <form action={addRfq} className="form-grid">
          <label><span>Title</span><input name="title" required /></label>
          <label><span>Due date</span><input name="due_date" type="date" /></label>
          <label className="span-2"><span>Notes</span><textarea name="notes" /></label>
          <div><button className="primary-button" type="submit">Create RFQ</button></div>
        </form>
      </section>
    </>
  );
}
