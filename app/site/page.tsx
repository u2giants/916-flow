import Link from "next/link";
import { and, asc, count, desc, eq, gte, lte } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { buildLookups, fmtDate, fmtMoney, todayNY } from "@/lib/queries/build";
import { Empty, Metric, NoneOpts, Opts } from "@/components/build/ui";
import { clearBlocker, logBlocker, raiseSiteChange, uploadSitePhotos } from "@/components/build/actions";

export default async function SitePage() {
  const p = await requireProject();
  const db = await getDb();
  const pid = p.id;
  const today = todayNY();
  const weekEnd = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const [lk, blockers, photos, bids, rfqRows, vendorCount, weekTasks, pendingChanges] = await Promise.all([
    buildLookups(pid),
    db.select().from(schema.siteBlockers).where(and(eq(schema.siteBlockers.projectId, pid), eq(schema.siteBlockers.status, "Open")))
      .orderBy(desc(schema.siteBlockers.createdAt)),
    db.select({ c: count() }).from(schema.sitePhotos).where(eq(schema.sitePhotos.projectId, pid)),
    db.select({ c: count() }).from(schema.bidPackages).where(eq(schema.bidPackages.projectId, pid)),
    db.select({ c: count() }).from(schema.rfqs).where(eq(schema.rfqs.projectId, pid)),
    db.select({ c: count() }).from(schema.vendors).where(eq(schema.vendors.projectId, pid)),
    db.select().from(schema.scheduleTasks).where(and(eq(schema.scheduleTasks.projectId, pid),
      gte(schema.scheduleTasks.startDate, today), lte(schema.scheduleTasks.startDate, weekEnd)))
      .orderBy(asc(schema.scheduleTasks.startDate)),
    db.select().from(schema.siteChangeRequests).where(eq(schema.siteChangeRequests.projectId, pid)),
  ]);
  const roomName = new Map(lk.rooms.map((r) => [r.id, r.name]));
  const pending = pendingChanges.filter((c) => c.status === "Pending");

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">ON SITE</p>
          <h1>Today on site</h1>
          <p className="muted">What the build needs, in order: today, what is blocked, photos, a change tied to the budget, and the week ahead.</p>
        </div>
      </header>

      <section className="panel">
        <div className="panel-title">
          <div><h2>Today</h2></div>
          <Link className="small-button" href="/field/control">Start today’s log</Link>
        </div>
        <p className="muted">Open the daily record to log weather, workers, work and deliveries for {fmtDate(today)}.</p>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Blockers</h2></div></div>
        {blockers.length === 0 ? <p className="muted">Nothing blocked right now.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Blocker</th><th>Room</th><th>Severity</th><th>Detail</th><th /></tr></thead>
            <tbody>{blockers.map((b) => (
              <tr key={b.id}>
                <td>{b.title}</td>
                <td>{b.roomId ? roomName.get(b.roomId) ?? "—" : "Project-wide"}</td>
                <td>{b.severity}</td>
                <td>{b.description ?? "—"}</td>
                <td>
                  <form action={clearBlocker}>
                    <input type="hidden" name="id" value={b.id} />
                    <button className="small-button" type="submit">Mark cleared</button>
                  </form>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <form action={logBlocker} className="form-grid">
          <label><span>What is blocked</span><input name="title" required placeholder="e.g. Plumbing rough can't start, no fixtures" /></label>
          <label><span>Room</span>
            <select name="room_id"><NoneOpts items={lk.rooms.map((r) => ({ id: r.id, label: r.name }))} noneLabel="Project-wide" /></select>
          </label>
          <label><span>Severity</span>
            <select name="severity"><Opts items={["High", "Critical", "Normal"]} /></select>
          </label>
          <label><span>Detail</span><textarea name="description" placeholder="What is needed to clear it" /></label>
          <div><button className="primary-button" type="submit">Log blocker</button></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-title">
          <div><h2>Photos</h2><p className="muted">{photos[0].c} photos on file.</p></div>
          <Link className="small-button" href="/field/photos">All photos</Link>
        </div>
        <form action={uploadSitePhotos} className="form-grid">
          <label><span>Caption</span><input name="caption" placeholder="What changed / what this proves" /></label>
          <label><span>Photos</span><input name="photos" type="file" accept="image/*" multiple /></label>
          <div><button className="primary-button" type="submit">Upload selected photos</button></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Raise a change</h2><p className="muted">Enter the cost impact. It is recorded as pending until the owner decides. Use a minus sign for a credit.</p></div></div>
        <form action={raiseSiteChange} className="form-grid">
          <label><span>What changed</span><input name="title" required placeholder="e.g. Extra steel at rear bearing wall" /></label>
          <label><span>Budget line it moves</span>
            <select name="budget_line_id"><NoneOpts items={lk.budgetLines.map((b) => ({ id: b.id, label: b.description }))} noneLabel="Choose a budget line" /></select>
          </label>
          <label><span>Cost impact (USD)</span><input name="amount" placeholder="e.g. 4200 or -1500" /></label>
          <label><span>Requested by</span><input name="requested_by" /></label>
          <label><span>Why</span><textarea name="reason" placeholder="Reason / field condition" /></label>
          <div><button className="primary-button" type="submit">Raise change</button></div>
        </form>
        {pending.length > 0 ? <p className="muted">{pending.length} pending change(s) waiting for owner decision.</p> : null}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>At a glance</h2></div></div>
        <div className="metric-grid">
          <Link href="/vendors"><Metric label="Vendors" value={vendorCount[0].c} /></Link>
          <Link href="/bids"><Metric label="Bids" value={bids[0].c} note="bid packages" /></Link>
          <Link href="/rfqs"><Metric label="RFQs" value={rfqRows[0].c} note="total" /></Link>
          <Metric label="Pending changes" value={pending.length} note={fmtMoney(pending.reduce((a, c) => a + Number(c.amount ?? 0), 0))} />
        </div>
      </section>

      <section className="panel">
        <div className="panel-title">
          <div><h2>Week ahead</h2></div>
          <Link className="small-button" href="/schedule">Full schedule</Link>
        </div>
        {weekTasks.length === 0 ? (
          <Empty>No activities start in the next seven days. Enter dates on the Schedule page or load the contractor schedule in Data Bridge.</Empty>
        ) : (
          <div className="table-wrap"><table>
            <thead><tr><th>Start</th><th>Activity</th><th>Status</th></tr></thead>
            <tbody>{weekTasks.map((t) => (
              <tr key={t.id}><td>{fmtDate(t.startDate)}</td><td>{t.name}</td><td>{t.status}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
