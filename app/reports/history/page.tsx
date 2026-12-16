import Link from "next/link";
import { requireProject } from "@/lib/project";
import { listSnapshots } from "@/lib/queries/overview";
import { money, count, dateText, estText, pctText } from "@/components/overview/format";

const c = (n: string) => `reports-module__-CZgYG__${n}`;

type Frozen = { metrics?: { budget: { forecast: number }; schedule?: { dateCoverage: number }; procurement?: { readyPct: number }; finishes?: { selectionsLeft: number } }; counts?: { total: number }; alertKeys?: string[] };

export default async function ReportsHistoryPage() {
  const project = await requireProject();
  const snaps = await listSnapshots(project.id); // newest first
  const latest = snaps[0];
  const prior = snaps[1];
  const latestFrozen = latest?.payload as Frozen | undefined;
  const priorFrozen = prior?.payload as Frozen | undefined;
  const forecastDelta = latestFrozen?.metrics && priorFrozen?.metrics
    ? latestFrozen.metrics.budget.forecast - priorFrozen.metrics.budget.forecast : null;

  return (
    <>
      <section className={c("hero")}>
        <div>
          <p className="eyebrow">OWNER INTELLIGENCE HISTORY</p>
          <h1>Weekly project movement</h1>
          <p className="muted">{project.name} · frozen weekly checkpoints for financial position, risk, readiness and field/design progress.</p>
        </div>
        <div className={c("actions")}>
          <Link className="small-button" href="/reports">Live owner report</Link>
          <Link className="small-button" href="/attention">Attention Center</Link>
        </div>
      </section>

      <section className={c("panel")}>
        <h2>Latest weekly narrative</h2>
        <p className="muted">Deterministic from frozen snapshot deltas—no invented historical values.</p>
        {snaps.length === 0 && <p>No week has been saved yet. Save this week from the live report to start the record.</p>}
        {latest && !prior && <p>Baseline established for the week of {dateText(latest.weekStart)}. Future weekly snapshots will measure movement against this saved state.</p>}
        {latest && prior && forecastDelta != null && (
          <p>
            Between the week of {dateText(prior.weekStart)} and {dateText(latest.weekStart)} the owner forecast moved by {money(forecastDelta)}
            {" "}and the attention count moved from {count(priorFrozen?.counts?.total ?? 0)} to {count(latestFrozen?.counts?.total ?? 0)}.
          </p>
        )}
      </section>

      <section className={c("panel")}>
        <h2>Snapshot history</h2>
        <p className="muted">Draft weeks can be refreshed from the live project. Locked weeks cannot be changed.</p>
        <div className={c("tableWrap")}>
          {snaps.length === 0 ? (
            <div className="empty-card">No weekly snapshots yet. Save the first week on the <Link href="/reports">Owner Reports</Link> page.</div>
          ) : (
            <table>
              <thead><tr>
                <th>Week</th><th>Status</th><th>Forecast</th><th>Forecast Δ</th><th>Attention</th><th>New / cleared</th>
                <th>Schedule dates</th><th>Procurement ready</th><th>Selections left</th><th>Captured</th>
              </tr></thead>
              <tbody>
                {snaps.map((s, i) => {
                  const f = s.payload as Frozen;
                  const before = snaps[i + 1]?.payload as Frozen | undefined;
                  const newKeys = (f.alertKeys ?? []).filter((k) => !(before?.alertKeys ?? []).includes(k)).length;
                  const cleared = (before?.alertKeys ?? []).filter((k) => !(f.alertKeys ?? []).includes(k)).length;
                  const delta = f.metrics && before?.metrics ? f.metrics.budget.forecast - before.metrics.budget.forecast : null;
                  return (
                    <tr key={s.id}>
                      <td><Link href={`/reports/history/${s.id}`}>{dateText(s.weekStart)}</Link></td>
                      <td>{s.status}</td>
                      <td>{f.metrics ? money(f.metrics.budget.forecast) : "—"}</td>
                      <td>{delta == null ? "Baseline" : money(delta)}</td>
                      <td>{count(f.counts?.total ?? 0)}</td>
                      <td>{before ? `${count(newKeys)} new · ${count(cleared)} cleared` : "Baseline"}</td>
                      <td>{f.metrics?.schedule ? pctText(f.metrics.schedule.dateCoverage) : "—"}</td>
                      <td>{f.metrics?.procurement ? pctText(f.metrics.procurement.readyPct) : "—"}</td>
                      <td>{f.metrics?.finishes ? count(f.metrics.finishes.selectionsLeft) : "—"}</td>
                      <td>{estText(s.capturedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </>
  );
}
