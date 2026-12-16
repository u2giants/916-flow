import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { fmtDate } from "@/lib/queries/build";
import { SCHEDULE_TABS, Tabs } from "@/components/build/ui";

const DAY = 86400000;
const ms = (d: string) => new Date(`${d}T12:00:00`).getTime();

export default async function GanttPage() {
  const p = await requireProject();
  const db = await getDb();
  const tasks = await db.select().from(schema.scheduleTasks)
    .where(eq(schema.scheduleTasks.projectId, p.id))
    .orderBy(asc(schema.scheduleTasks.startDate), asc(schema.scheduleTasks.name));
  const dated = tasks.filter((t) => t.startDate && t.finishDate);
  const undated = tasks.filter((t) => !(t.startDate && t.finishDate));
  const min = dated.length ? Math.min(...dated.map((t) => ms(t.startDate!))) : 0;
  const max = dated.length ? Math.max(...dated.map((t) => ms(t.finishDate!))) : DAY;
  const span = Math.max(DAY, max - min);
  const left = (d: string) => ((ms(d) - min) / span) * 100;
  const width = (a: string, b: string) => Math.max(0.5, ((ms(b) - ms(a)) / span) * 100);

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">SCHEDULE · GANTT</p>
          <h1>Construction Gantt</h1>
          <p className="muted">Current schedule bars with baseline comparison and critical-path emphasis. Unscheduled activities remain visible instead of receiving assumed dates.</p>
        </div>
      </header>
      <Tabs active="/schedule/gantt" items={SCHEDULE_TABS} />

      <section className="panel">
        {dated.length === 0 ? (
          <div className="empty-card">
            <p>No dated activities yet. The Gantt fills in once current start and finish dates are entered on the Schedule page.</p>
          </div>
        ) : (
          <div className="table-wrap">
            {dated.map((t) => (
              <div key={t.id} style={{ display: "grid", gridTemplateColumns: "240px 1fr", alignItems: "center", gap: 8, padding: "4px 0" }}>
                <div>{t.taskCode ? `${t.taskCode} · ` : ""}{t.name}{t.critical ? " (critical)" : ""}</div>
                <div style={{ position: "relative", height: 16, background: "rgba(0,0,0,0.04)" }}>
                  {t.baselineStartDate && t.baselineFinishDate ? (
                    <div title="Baseline" style={{ position: "absolute", top: 0, height: 4, left: `${left(t.baselineStartDate)}%`,
                      width: `${width(t.baselineStartDate, t.baselineFinishDate)}%`, background: "#999" }} />
                  ) : null}
                  <div title={`${fmtDate(t.startDate)} to ${fmtDate(t.finishDate)}`}
                    style={{ position: "absolute", top: 6, height: 10, left: `${left(t.startDate!)}%`,
                      width: `${width(t.startDate!, t.finishDate!)}%`, background: t.critical ? "#c0392b" : "#2c7a7b", borderRadius: 3 }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {undated.length > 0 ? (
        <section className="panel">
          <div className="panel-title"><div><h2>Not yet dated</h2><p className="muted">Shown without bars so no date is assumed.</p></div></div>
          <ul>{undated.map((t) => <li key={t.id}>{t.taskCode ? `${t.taskCode} · ` : ""}{t.name}</li>)}</ul>
        </section>
      ) : null}
    </>
  );
}
