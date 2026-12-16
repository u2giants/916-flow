import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { fmtDate } from "@/lib/queries/build";
import { Empty, NoneOpts, Opts, SCHEDULE_TABS, Tabs } from "@/components/build/ui";
import { linkProcurementToTask } from "@/components/build/actions";

export default async function ScheduleLinksPage() {
  const p = await requireProject();
  const db = await getDb();
  const pid = p.id;
  const [items, tasks, links] = await Promise.all([
    db.select().from(schema.procurementItems).where(eq(schema.procurementItems.projectId, pid)).orderBy(asc(schema.procurementItems.itemName)),
    db.select().from(schema.scheduleTasks).where(eq(schema.scheduleTasks.projectId, pid)).orderBy(asc(schema.scheduleTasks.name)),
    db.select().from(schema.procurementTaskLinks).where(eq(schema.procurementTaskLinks.projectId, pid)),
  ]);
  const linkedIds = new Set(links.map((l) => l.procurementItemId));
  const unlinked = items.filter((i) => !linkedIds.has(i.id));
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const itemById = new Map(items.map((i) => [i.id, i]));
  const taskOptions = tasks.map((t) => ({ id: t.id, label: `${t.taskCode ? `${t.taskCode} · ` : ""}${t.name}` }));

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">SCHEDULE · MATERIAL LINKS</p>
          <h1>Material-to-schedule handoff</h1>
          <p className="muted">Connect each active procurement item to the construction activity it can delay. A suggestion from the same room is not a dependency until you confirm it.</p>
        </div>
      </header>
      <Tabs active="/schedule/links" items={SCHEDULE_TABS} />

      <section className="panel">
        <div className="panel-title"><div><h2>Unlinked procurement queue</h2>
          <p className="muted">Confirm a suggested activity or choose another one.</p></div></div>
        {unlinked.length === 0 ? <Empty>Every procurement item is linked, or none exist yet. Add items on the Procurement page.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Procurement item</th><th>Status</th><th>Timing</th><th>Link to activity</th></tr></thead>
            <tbody>{unlinked.map((i) => {
              const suggested = tasks.find((t) => t.roomId && t.roomId === i.roomId);
              return (
                <tr key={i.id}>
                  <td>{i.itemName}</td>
                  <td>{i.status ?? "—"}</td>
                  <td>On site {fmtDate(i.requiredOnSiteDate)}</td>
                  <td>
                    <form action={linkProcurementToTask} className="form-grid">
                      <input type="hidden" name="procurement_item_id" value={i.id} />
                      <select name="schedule_task_id" required defaultValue={suggested?.id ?? ""}>
                        <NoneOpts items={taskOptions} noneLabel="Choose activity" />
                      </select>
                      <select name="relationship" defaultValue="Needed before start">
                        <Opts items={["Needed before start", "Needed before finish", "Installed during activity"]} />
                      </select>
                      <input name="buffer_days" type="number" placeholder="Buffer days" />
                      <button className="small-button" type="submit">Confirm link</button>
                    </form>
                  </td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Current procurement dependencies</h2>
          <p className="muted">These links drive material-versus-activity risk on the readiness page.</p></div></div>
        {links.length === 0 ? <p className="muted">No confirmed material-to-activity links yet.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Activity</th><th>Procurement item</th><th>Relationship</th><th>Task date</th></tr></thead>
            <tbody>{links.map((l) => {
              const t = taskById.get(l.scheduleTaskId);
              return (
                <tr key={l.id}>
                  <td>{t?.name ?? "—"}</td>
                  <td>{itemById.get(l.procurementItemId)?.itemName ?? "—"}</td>
                  <td>{l.relationship}{l.bufferDays ? ` (${l.bufferDays} d buffer)` : ""}</td>
                  <td>{fmtDate(t?.startDate)}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
