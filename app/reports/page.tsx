import Link from "next/link";
import { requireProject } from "@/lib/project";
import { getOwnerSnapshot, listSnapshots, roomCompleteness, weekStartOf } from "@/lib/queries/overview";
import { money, count, dateText, estText, pctText } from "@/components/overview/format";
import { saveWeeklySnapshot } from "@/components/overview/actions";

const c = (n: string) => `reports-module__-CZgYG__${n}`;

export default async function ReportsPage() {
  const project = await requireProject();
  const { d, today, metrics: m, alerts, counts } = await getOwnerSnapshot(project.id);
  const snaps = await listSnapshots(project.id);
  const names = new Map(d.users.map((u) => [u.id, u.fullName]));
  const weekStart = weekStartOf(today);
  const weekEnd = new Date(weekStart + "T00:00:00Z");
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);
  const thisWeek = snaps.find((s) => s.weekStart === weekStart);
  const actionable = alerts.filter((a) => !a.snoozed);
  const rooms = d.rooms.filter((r) => r.active).map((r) => ({ room: r, ...roomCompleteness(r, d) })).sort((a, b) => a.score - b.score);
  const u = m.untracked;

  return (
    <>
      <section className={c("hero")}>
        <div>
          <p className="eyebrow">WEEKLY OWNER REPORT</p>
          <h1>{project.name}</h1>
          <p className="muted">
            Week of {dateText(weekStart)} – {dateText(weekEnd.toISOString().slice(0, 10))} · generated {estText(new Date())}
          </p>
        </div>
        <div className={c("actions")}>
          <Link className="small-button" href="/reports/history">History</Link>
          <Link className="small-button" href="/attention">Attention</Link>
          <Link className="small-button" href="/reports/weekly.pdf">Export PDF</Link>
          <Link className="small-button" href="/reports/weekly.xls">Export Excel</Link>
          <Link className="small-button" href="/dashboard">Dashboard</Link>
        </div>
      </section>

      <section className={c("panel")}>
        <div className={c("panelHeader")}>
          <div>
            <h2>Weekly intelligence snapshot</h2>
            <p className="muted">
              {thisWeek ? `This week was saved ${estText(thisWeek.capturedAt)} (${thisWeek.status}).` : "This week has not been saved yet. Capture it to establish or advance the historical record."}
            </p>
          </div>
          <form action={saveWeeklySnapshot}>
            <button className="primary-button" type="submit">Save this week</button>
          </form>
        </div>
        <p><Link href="/reports/history">{count(snaps.length)} saved {snaps.length === 1 ? "week" : "weeks"}</Link></p>
      </section>

      <section className={c("summaryBand")}>
        <p className="eyebrow">EXECUTIVE SUMMARY</p>
        <p>
          The current owner forecast is {money(m.budget.forecast)} against a revised budget of {money(m.budget.revised)}, producing a forecast
          variance of {money(m.budget.variance)}. There are {count(counts.total)} attention items, of which {count(counts.critical)} are critical.
          Room completeness averages {pctText(m.rooms.completenessAvg)}.
        </p>
      </section>

      <section className={c("panel")}>
        <h2>Financial position</h2>
        <div className={c("tableWrap")}>
          <table>
            <thead><tr>
              <th>Original owner budget</th><th>Revised budget</th><th>Forecast final cost</th><th>Forecast variance</th>
              <th>Committed</th><th>Invoiced</th><th>Paid</th><th>Allowance exposure</th><th>Pending changes</th>
              <th>GC estimate</th><th>Owner forecast vs GC</th>
            </tr></thead>
            <tbody><tr>
              <td>{money(m.budget.original)}</td><td>{money(m.budget.revised)}</td><td>{money(m.budget.forecast)}</td><td>{money(m.budget.variance)}</td>
              <td>{money(u.committed.value)}</td><td>{money(u.invoiced.value)}</td><td>{money(u.paid.value)}</td><td>{money(m.allowance.exposure)}</td><td>{u.pendingChanges.note}</td>
              <td>{money(m.gc.estimateTotal)}</td><td>{money(m.gc.ownerVsGc)}</td>
            </tr></tbody>
          </table>
        </div>
      </section>

      <section className={c("panel")}>
        <h2>Control readiness</h2>
        <div className={c("kpiGrid")}>
          <div><span>Schedule date coverage</span><strong>{pctText(m.schedule.dateCoverage)}</strong><small>{count(m.schedule.datedCount)} of {count(m.schedule.activeCount)} dated</small></div>
          <div><span>Procurement release readiness</span><strong>{count(m.procurement.ready)} / {count(m.procurement.total)}</strong></div>
          <div><span>Selections left</span><strong>{count(m.finishes.selectionsLeft)}</strong><small>{count(m.finishes.unpriced)} unpriced</small></div>
          <div><span>Room completeness</span><strong>{pctText(m.rooms.completenessAvg)}</strong></div>
        </div>
      </section>

      <section className={c("panel")}>
        <h2>Owner attention snapshot</h2>
        <p>{count(counts.total)} total · {count(counts.critical)} critical · {count(counts.high)} high · {count(counts.medium)} medium · {count(counts.snoozed)} snoozed</p>
      </section>

      <section className={c("panel")}>
        <h2>Scope-gap dashboard</h2>
        <p>{count(m.scope.exposure)} owner-exposed scope lines · {count(m.scope.notFound)} not found in GC scope.</p>
      </section>

      <section className={c("panel")}>
        <div className={c("panelHeader")}>
          <div>
            <h2>Actionable owner attention register</h2>
            <p className="muted">Derived from source modules, then sorted by severity and due date. Snoozed items stay auditable but are excluded here.</p>
          </div>
          <Link href="/attention">Manage</Link>
        </div>
        <div className={c("tableWrap")}>
          {actionable.length === 0 ? (
            <div className="empty-card">No actionable alerts. Data Bridge imports create the records these alerts come from.</div>
          ) : (
            <table>
              <thead><tr><th>Severity</th><th>Category</th><th>Alert</th><th>Owner / state</th><th>Due</th><th>Amount</th></tr></thead>
              <tbody>
                {actionable.map((a) => (
                  <tr key={a.key}>
                    <td><span className={`${c("badge")} ${c(a.severity.toLowerCase())}`}>{a.severity}</span></td>
                    <td>{a.category}</td>
                    <td><Link href={a.href}>{a.title}</Link><div className="muted">{a.detail}</div></td>
                    <td>{a.assignedTo ? names.get(a.assignedTo) : "Unassigned"} · {a.disposition}</td>
                    <td>{dateText(a.dueDate)}</td>
                    <td>{a.amount != null ? money(a.amount) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <section className={c("panel")} id="rooms">
        <h2>Room completeness</h2>
        <p className="muted">Five checks per room: plan linkage, finish coverage, selections resolved, pricing resolved, quantities verified.</p>
        <div className={c("tableWrap")}>
          {rooms.length === 0 ? (
            <div className="empty-card">No rooms yet. Import rooms in <Link href="/data">Data Bridge</Link>.</div>
          ) : (
            <table>
              <thead><tr><th>Room</th><th>Level</th><th>Checks passed</th><th>Completeness</th></tr></thead>
              <tbody>
                {rooms.map(({ room, passed, score }) => (
                  <tr key={room.id}>
                    <td><Link href={`/locations/${room.id}`}>{room.code ? `${room.code} · ` : ""}{room.name}</Link></td>
                    <td>{room.level ?? "—"}</td>
                    <td>{passed} / 5</td>
                    <td>{score}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </>
  );
}
