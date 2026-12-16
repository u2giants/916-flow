import Link from "next/link";
import { requireProject } from "@/lib/project";
import { getOwnerSnapshot, listSnapshots, roomCompleteness, addDays, type AttentionRow } from "@/lib/queries/overview";
import { money, count, dateText, estText, severityClass } from "@/components/overview/format";

const c = (n: string) => `dashboard-module__Gx_nyq__${n}`;

function tone(bad: number, warn = 0) {
  return bad > 0 ? "bad" : warn > 0 ? "warn" : "good";
}

export default async function DashboardPage() {
  const project = await requireProject();
  const { d, today, metrics: m, alerts, counts } = await getOwnerSnapshot(project.id);
  const snaps = await listSnapshots(project.id);
  const names = new Map(d.users.map((u) => [u.id, u.fullName]));
  const actionable = alerts.filter((a) => !a.snoozed);
  const feed = actionable.slice(0, 12);
  const lookaheadEnd = addDays(today, 21);
  const lookahead = d.tasks
    .filter((t) => !/complete/i.test(t.status ?? "") && t.startDate && t.startDate >= today && t.startDate <= lookaheadEnd)
    .sort((a, b) => (a.startDate ?? "").localeCompare(b.startDate ?? ""))
    .slice(0, 10);
  const rooms = d.rooms
    .filter((r) => r.active)
    .map((r) => ({ room: r, score: roomCompleteness(r, d).score }))
    .sort((a, b) => a.score - b.score)
    .slice(0, 8);
  const [latest, prior] = snaps;
  type Frozen = { metrics?: typeof m; counts?: { total?: number } };
  const latestFrozen = latest?.payload as Frozen | undefined;
  const priorFrozen = prior?.payload as Frozen | undefined;
  // Movement is only between two frozen weeks; never reconstructed from live data.
  const sincePrior = latestFrozen?.metrics && priorFrozen?.metrics ? {
    forecast: latestFrozen.metrics.budget.forecast - priorFrozen.metrics.budget.forecast,
    attention: (latestFrozen.counts?.total ?? 0) - (priorFrozen.counts?.total ?? 0),
  } : null;
  const u = m.untracked;

  return (
    <>
      <section className={c("hero")}>
        <div>
          <p className="eyebrow">OWNER COMMAND CENTER</p>
          <h1>{project.name}</h1>
          <p className="muted">
            {[project.address, project.city, project.state].filter(Boolean).join(", ") || "No address yet"}
            {project.phase ? ` · ${project.phase}` : ""}
          </p>
        </div>
        <div className={c("heroActions")}>
          <span className={c("asOf")}>As of {estText(new Date())}</span>
          <Link className="small-button" href="/attention">Open Attention</Link>
          <Link className="small-button" href="/reports">Weekly Report</Link>
        </div>
      </section>

      <section className={c("alertStrip")}>
        <div>
          <span>Actionable owner attention</span>
          <strong>{count(actionable.length)}</strong>
        </div>
        <div className={c("alertCounts")}>
          <span className={c("critical")}>{counts.critical} critical</span>
          <span className={c("high")}>{counts.high} high</span>
          <span className={c("medium")}>{counts.medium} medium</span>
        </div>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <p className="eyebrow">WEEKLY MOVEMENT</p>
            <h2>What changed since the last saved week</h2>
            <p className="muted">Historical movement comes only from frozen weekly snapshots. No prior-week values are reconstructed.</p>
          </div>
          <Link href="/reports/history">Open history</Link>
        </div>
        <div>
          {!latest && <p>No week has been saved yet. Save this week on the Owner Reports page to establish the baseline.</p>}
          {latest && !prior && <p>Baseline established for the week of {dateText(latest.weekStart)}. Future weekly snapshots will measure movement against this saved state.</p>}
          {latest && prior && sincePrior && (
            <p>
              Forecast {sincePrior.forecast >= 0 ? "up" : "down"} {money(Math.abs(sincePrior.forecast))} and attention items
              {sincePrior.attention >= 0 ? " up " : " down "}{Math.abs(sincePrior.attention)} since the week of {dateText(prior.weekStart)}.
            </p>
          )}
        </div>
      </section>

      <section className={c("financialGrid")}>
        <article className={c("financialCard")}>
          <span>Owner forecast</span>
          <strong>{money(m.budget.forecast)}</strong>
          <small>Current all-in forecast from owner budget</small>
        </article>
        <article className={c("financialCard")}>
          <span>Revised budget</span>
          <strong>{money(m.budget.revised)}</strong>
          <small>Original + approved budget changes</small>
        </article>
        <article className={c("financialCard")}>
          <span>Forecast variance</span>
          <strong>{money(m.budget.variance)}</strong>
          <small>Forecast minus revised budget</small>
        </article>
        <article className={c("financialCard")}>
          <span>GC estimate</span>
          <strong>{money(m.gc.estimateTotal)}</strong>
          <small>{count(m.gc.estimateCount)} estimate revisions · owner forecast vs GC {money(m.gc.ownerVsGc)}</small>
        </article>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <p className="eyebrow">CONTROL DASHBOARD</p>
            <h2>What requires attention</h2>
            <p className="muted">Source records create the risk. Attention adds assignment, acknowledgement and snooze without hiding unresolved source conditions.</p>
          </div>
        </div>
        <div className={c("attentionGrid")}>
          <Link className={`${c("attentionCard")} ${c(tone(counts.total))}`} href="/attention">
            <span>Owner attention</span><strong>{count(counts.total)}</strong>
            <small>{count(counts.unassigned)} unassigned · {count(counts.snoozed)} snoozed</small>
          </Link>
          <Link className={`${c("attentionCard")} ${c(tone(m.scope.exposure))}`} href="/scope">
            <span>Scope exposure</span><strong>{count(m.scope.exposure)}</strong>
            <small>{count(m.scope.notFound)} not found in GC scope</small>
          </Link>
          <Link className={`${c("attentionCard")} ${c(tone(0, m.allowance.exposure > 0 ? 1 : 0))}`} href="/budget">
            <span>Allowance exposure</span><strong>{money(m.allowance.exposure)}</strong>
            <small>{count(m.allowance.unpricedLines)} unpriced budget lines</small>
          </Link>
          <Link className={`${c("attentionCard")} ${c("good")}`} href="/changes">
            <span>Change exposure</span><strong>{count(u.pendingChanges.value)}</strong>
            <small>{u.pendingChanges.note}</small>
          </Link>
          <Link className={`${c("attentionCard")} ${c(tone(m.procurement.lateDeliveries + m.procurement.selectionRisks))}`} href="/procurement">
            <span>Procurement risk</span><strong>{count(m.procurement.lateDeliveries)}</strong>
            <small>{count(m.procurement.lateDeliveries)} late deliveries · {count(m.procurement.selectionRisks)} selection risks</small>
          </Link>
          <Link className={`${c("attentionCard")} ${c(tone(m.schedule.criticalLate + m.schedule.decisionsOverdue))}`} href="/schedule">
            <span>Schedule risk</span><strong>{count(m.schedule.criticalLate)}</strong>
            <small>{count(m.schedule.criticalLate)} critical late · {count(m.schedule.decisionsOverdue)} owner decisions overdue</small>
          </Link>
          <Link className={`${c("attentionCard")} ${c("good")}`} href="/decisions">
            <span>Open RFIs</span><strong>{count(u.openRfis.value)}</strong>
            <small>{u.openRfis.note}</small>
          </Link>
          <Link className={`${c("attentionCard")} ${c("good")}`} href="/payments">
            <span>Upcoming payments</span><strong>{money(u.upcomingPayments.value)}</strong>
            <small>{u.upcomingPayments.note}</small>
          </Link>
          <Link className={`${c("attentionCard")} ${c("good")}`} href="/field">
            <span>Open punch</span><strong>{count(u.openPunch.value)}</strong>
            <small>{u.openPunch.note}</small>
          </Link>
          <Link className={`${c("attentionCard")} ${c(m.rooms.completenessAvg < 100 ? "warn" : "good")}`} href="/reports#rooms">
            <span>Room completeness</span><strong>{m.rooms.completenessAvg}%</strong>
            <small>Plan + finish + selection + pricing + quantity controls</small>
          </Link>
        </div>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <p className="eyebrow">READINESS</p>
            <h2>Can the project controls be trusted yet?</h2>
            <p className="muted">Readiness is kept separate from true project lateness so missing data never masquerades as a real schedule or cost event.</p>
          </div>
        </div>
        <div className={c("attentionGrid")}>
          <Link className={`${c("attentionCard")} ${c(tone(0, m.schedule.dateCoverage < 100 ? 1 : 0))}`} href="/schedule">
            <span>Schedule date coverage</span><strong>{m.schedule.dateCoverage}%</strong>
            <small>{count(m.schedule.datedCount)} of {count(m.schedule.activeCount)} active activities dated</small>
          </Link>
          <Link className={`${c("attentionCard")} ${c("warn")}`} href="/procurement">
            <span>Procurement release readiness</span><strong>{count(m.procurement.ready)} / {count(m.procurement.total)}</strong>
            <small>Items ready to release into purchasing control</small>
          </Link>
          <Link className={`${c("attentionCard")} ${c("warn")}`} href="/design/budget">
            <span>Design selected / target</span><strong>{money(m.finishes.selectedTarget)}</strong>
            <small>{money(m.finishes.finishTarget)} category target · {count(m.finishes.overTarget)} over target</small>
          </Link>
          <Link className={`${c("attentionCard")} ${c("good")}`} href="/field/control">
            <span>Field carry-forward</span><strong>{count(u.fieldCarry.value)}</strong>
            <small>{u.fieldCarry.note}</small>
          </Link>
        </div>
      </section>

      <section className={c("twoCol")}>
        <article className={c("section")}>
          <div className={c("sectionHeader")}>
            <div>
              <p className="eyebrow">INTELLIGENCE FEED</p>
              <h2>Highest-priority actionable items</h2>
            </div>
            <Link href="/attention">Manage all</Link>
          </div>
          <div className={c("alertList")}>
            {feed.length === 0 && <div className={c("empty")}>No open alerts. Data Bridge imports create the source records these alerts come from.</div>}
            {feed.map((a: AttentionRow) => (
              <Link key={a.key} className={c("alertRow")} href={a.href}>
                <span className={`${c("severityDot")} ${c(severityClass(a.severity))}`} />
                <div>
                  <strong>{a.title}</strong>
                  <p>{a.detail}</p>
                </div>
                <div className={c("alertMeta")}>
                  <span className={`${c("badge")} ${c(severityClass(a.severity))}`}>{a.severity}</span>
                  <small>{a.assignedTo ? names.get(a.assignedTo) ?? "Assigned" : "Open"}</small>
                </div>
              </Link>
            ))}
          </div>
        </article>
        <article className={c("section")}>
          <div className={c("sectionHeader")}>
            <div>
              <p className="eyebrow">21-DAY LOOKAHEAD</p>
              <h2>Upcoming schedule work</h2>
            </div>
            <Link href="/schedule">Open schedule</Link>
          </div>
          <div className={c("scheduleList")}>
            {lookahead.length === 0 && (
              <div className={c("empty")}>No dated tasks fall inside the next 21 days. Check schedule date coverage above before treating this as a clear lookahead.</div>
            )}
            {lookahead.map((t) => (
              <div key={t.id} className={c("alertRow")}>
                <div><strong>{t.name}</strong><p>{t.responsibleParty || "No responsible party"}</p></div>
                <div className={c("alertMeta")}><small>{dateText(t.startDate)}</small></div>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <div>
            <p className="eyebrow">ROOM CONTROL</p>
            <h2>Lowest completeness first</h2>
            <p className="muted">Completeness is a five-check control score: plan linkage, finish coverage, selections resolved, pricing resolved and quantities verified.</p>
          </div>
          <Link href="/reports#rooms">Full room report</Link>
        </div>
        <div className={c("alertList")}>
          {rooms.length === 0 && <div className={c("empty")}>No rooms yet. Import rooms in Data Bridge to start the room control score.</div>}
          {rooms.map(({ room, score }) => (
            <Link key={room.id} className={c("alertRow")} href={`/locations/${room.id}`}>
              <div><strong>{room.code ? `${room.code} · ` : ""}{room.name}</strong><p>{room.level ?? "No level"}</p></div>
              <div className={c("alertMeta")}><strong>{score}%</strong></div>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
