import Link from "next/link";
import { requireProject } from "@/lib/project";
import { roomHandoffRows } from "@/lib/queries/design2";
import { issueRoomRelease } from "@/lib/queries/design2-actions";
import { EmptyCard, PageHead, Metric } from "@/components/design2/ui";

export default async function HandoffPage() {
  const project = await requireProject();
  const rows = await roomHandoffRows(project.id);
  const blocked = rows.filter((r) => r.state === "blocked").length;

  return (
    <>
      <PageHead eyebrow="Design handoff & room sign-off" title="Room completion."
        actions={<><Link className="small-button" href="/design/setup/rooms">Open rooms</Link><Link className="small-button" href="/design/releases">Release register</Link></>}>
        Warnings stay visible but do not silently become design blockers. Procurement and schedule remain separate downstream controls.
      </PageHead>

      <section className="metric-grid">
        <Metric label="Rooms" value={rows.length} />
        <Metric label="Blocked" value={blocked} />
        <Metric label="Released" value={rows.filter((r) => r.currentRelease).length} />
      </section>

      {rows.length === 0 ? (
        <EmptyCard title="No rooms yet." href="/data" label="Open Data Bridge">Load rooms before handing off design packages.</EmptyCard>
      ) : (
        <section className="handoff-module__P-Jkta__roomCard" style={{ display: "block" }}>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Room</th><th>State</th><th>Required choices</th><th>Blockers</th><th>Review items</th><th>Release</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.room.id}>
                    <td><strong>{r.room.name}</strong><div className="muted">{[r.room.code, r.room.level].filter(Boolean).join(" · ")}</div></td>
                    <td><span className={`status-token ${r.state}`}>{r.state}</span></td>
                    <td>{r.requiredDone} / {r.requiredCount}</td>
                    <td>{r.blockers}</td>
                    <td>{r.review}</td>
                    <td>
                      {r.currentRelease ? `Revision ${r.currentRelease.revision}` : "Not released"}
                      <form action={issueRoomRelease} style={{ marginTop: 4 }}>
                        <input type="hidden" name="room_id" value={r.room.id} />
                        <button className="small-button" type="submit" disabled={r.blockers > 0}>
                          {r.releaseCount ? "Issue new revision" : "Release room"}
                        </button>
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
