import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { buildLookups, fmtDate, fmtMoney, sumMoney } from "@/lib/queries/build";
import { Empty } from "@/components/build/ui";

export default async function BidPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await requireProject();
  const db = await getDb();
  const pid = p.id;
  const [pkg] = await db.select().from(schema.bidPackages)
    .where(and(eq(schema.bidPackages.id, id), eq(schema.bidPackages.projectId, pid))).limit(1);
  if (!pkg) notFound();

  const [lk, invites, quotes] = await Promise.all([
    buildLookups(pid),
    db.select().from(schema.bidInvites).where(and(eq(schema.bidInvites.bidPackageId, id), eq(schema.bidInvites.projectId, pid))),
    db.select().from(schema.bidQuotes).where(and(eq(schema.bidQuotes.bidPackageId, id), eq(schema.bidQuotes.projectId, pid))).orderBy(asc(schema.bidQuotes.createdAt)),
  ]);
  const vendorName = new Map(lk.vendors.map((v) => [v.id, v.name]));
  const costCode = lk.costCodes.find((c) => c.id === pkg.costCodeId);
  const room = lk.rooms.find((r) => r.id === pkg.roomId);

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">BID PACKAGE PREVIEW</p>
          <h1>{pkg.packageNo} · {pkg.title}</h1>
          <p className="muted">Read-only closeout preview · {pkg.status}</p>
        </div>
        <Link className="small-button" href={`/bids/${id}`}>← Package control</Link>
      </header>

      <section className="panel">
        <h2>Scope</h2>
        <p>{pkg.description ?? "No scope description yet."}</p>
        <p className="muted">Cost code: {costCode ? `${costCode.code} · ${costCode.name}` : "—"} · Room: {room?.name ?? "Project-wide"} · Bid due: {fmtDate(pkg.bidDueDate)}</p>
      </section>

      <section className="panel">
        <h2>Selected bidders</h2>
        {invites.length === 0 ? <Empty>No bidders selected.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Vendor</th><th>Status</th><th>Due</th></tr></thead>
            <tbody>{invites.map((i) => (
              <tr key={i.id}><td>{vendorName.get(i.vendorId) ?? "—"}</td><td>{i.status}</td><td>{fmtDate(i.responseDueDate)}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <section className="panel">
        <h2>Bid comparison</h2>
        {quotes.length === 0 ? <Empty>No quotes recorded.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Vendor</th><th>Revision</th><th>Status</th><th>Total</th></tr></thead>
            <tbody>{quotes.map((q) => {
              const total = q.subtotal
                ? sumMoney([q.subtotal, q.taxAmount, q.freightAmount, q.installationAmount, q.otherAmount])
                : null;
              return (
                <tr key={q.id}>
                  <td>{vendorName.get(q.vendorId) ?? "—"}</td>
                  <td>{q.revision}</td>
                  <td>{q.status}</td>
                  <td>{total === null ? "Unpriced" : fmtMoney(total)}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
