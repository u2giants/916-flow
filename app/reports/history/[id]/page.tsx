import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProject } from "@/lib/project";
import { getSnapshot } from "@/lib/queries/overview";
import { money, count, dateText, estText, pctText, severityClass } from "@/components/overview/format";
import { lockSnapshot } from "@/components/overview/actions";

const c = (n: string) => `reports-module__-CZgYG__${n}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Alert = { key: string; severity: string; category: string; title: string; detail: string; dueDate: string | null; amount: number | null; snoozed: boolean };
type Payload = {
  metrics: {
    budget: { original: number; revised: number; forecast: number; variance: number };
    allowance: { exposure: number };
    schedule: { dateCoverage: number };
    procurement: { readyPct: number };
    finishes: { selectionsLeft: number };
    rooms: { completenessAvg: number };
    scope: { exposure: number };
  };
  counts: { total: number; critical: number; high: number; medium: number; snoozed: number };
  alerts: Alert[];
};

export default async function SnapshotPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await requireProject();
  if (!UUID.test(id)) notFound();
  const row = await getSnapshot(project.id, id);
  if (!row) notFound();
  const p = row.payload as unknown as Payload;
  const m = p.metrics;

  return (
    <>
      <section className={c("hero")}>
        <div>
          <p className="eyebrow">FROZEN OWNER SNAPSHOT</p>
          <h1>Week of {dateText(row.weekStart)}</h1>
          <p className="muted">{row.status} · captured {estText(row.capturedAt)}</p>
        </div>
        <div className={c("actions")}>
          <Link className="small-button" href="/reports/history">History</Link>
          <Link className="small-button" href="/reports">Live report</Link>
          {row.status !== "Locked" && (
            <form action={lockSnapshot}>
              <input type="hidden" name="id" value={row.id} />
              <button className="small-button" type="submit">Lock this week</button>
            </form>
          )}
        </div>
      </section>

      <section className={c("panel")}>
        <h2>Weekly movement</h2>
        {row.note && <p className="muted">Owner report note: {row.note}</p>}
        <p>Baseline established for the week of {dateText(row.weekStart)}. Figures below are exactly as captured.</p>
      </section>

      <section className={c("panel")}>
        <h2>Frozen financial position</h2>
        <div className={c("tableWrap")}>
          <table>
            <thead><tr><th>Original budget</th><th>Revised budget</th><th>Forecast final cost</th><th>Forecast variance</th><th>Allowance exposure</th></tr></thead>
            <tbody><tr>
              <td>{money(m.budget.original)}</td><td>{money(m.budget.revised)}</td><td>{money(m.budget.forecast)}</td>
              <td>{money(m.budget.variance)}</td><td>{money(m.allowance.exposure)}</td>
            </tr></tbody>
          </table>
        </div>
      </section>

      <section className={c("panel")}>
        <h2>Frozen readiness</h2>
        <div className={c("kpiGrid")}>
          <div><span>Schedule date coverage</span><strong>{pctText(m.schedule.dateCoverage)}</strong></div>
          <div><span>Procurement ready</span><strong>{pctText(m.procurement.readyPct)}</strong></div>
          <div><span>Selections left</span><strong>{count(m.finishes.selectionsLeft)}</strong></div>
          <div><span>Room completeness</span><strong>{pctText(m.rooms.completenessAvg)}</strong></div>
        </div>
      </section>

      <section className={c("panel")}>
        <h2>Frozen alert set</h2>
        <p className="muted">This is the source-risk set captured with the week, including items that were snoozed in the live workflow.</p>
        <div className={c("tableWrap")}>
          {p.alerts.length === 0 ? (
            <div className="empty-card">No alerts were open when this week was captured.</div>
          ) : (
            <table>
              <thead><tr><th>Severity</th><th>Category</th><th>Alert</th><th>Workflow</th><th>Due</th><th>Amount</th></tr></thead>
              <tbody>
                {p.alerts.map((a) => (
                  <tr key={a.key}>
                    <td><span className={`${c("badge")} ${c(severityClass(a.severity))}`}>{a.severity}</span></td>
                    <td>{a.category}</td>
                    <td>{a.title}<div className="muted">{a.detail}</div></td>
                    <td>{a.snoozed ? "Snoozed" : "Active"}</td>
                    <td>{dateText(a.dueDate)}</td>
                    <td>{a.amount != null ? money(a.amount) : "—"}</td>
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
