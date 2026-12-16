import Link from "next/link";
import { requireProject } from "@/lib/project";
import { loadRoomSummaries } from "@/lib/queries/design";
import { saveRoomSignoff } from "@/app/design/actions";
import { EmptyCard, Metric, cc } from "@/components/design/ui";

export default async function ReviewPage() {
  const project = await requireProject();
  const rooms = await loadRoomSummaries(project.id);
  const signed = rooms.filter((r) => r.signedAt && !r.stale).length;
  const byLevel = new Map<string, typeof rooms>();
  for (const r of rooms) {
    const key = r.room.level || "Unassigned";
    byLevel.set(key, [...(byLevel.get(key) ?? []), r]);
  }

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">Design · review</p>
        <h1>Review &amp; sign off</h1>
        <p className="muted">Walk each room, see what is chosen, and sign it off when it looks right. A room with open items cannot be signed. A signed room goes stale if its choices change later.</p>
      </header>

      <div className="metric-grid">
        <Metric label="Rooms" value={rooms.length} />
        <Metric label="Signed off" value={signed} />
        <Metric label="Stale" value={rooms.filter((r) => r.stale).length} hint="Changed after sign-off" />
      </div>

      {rooms.length === 0 ? <EmptyCard title="No rooms yet." /> : [...byLevel.entries()].map(([level, list]) => (
        <section key={level} className={cc("section")}>
          <div className={cc("sectionHeader")}><div><h2>{level}</h2></div></div>
          {list.map((r) => {
            const ready = r.blockers.length === 0;
            return (
              <div key={r.room.id} className="panel" style={{ marginBottom: 16 }}>
                <div className={cc("sectionHeader")}>
                  <div>
                    <h3><Link href={`/finishes/${r.room.id}`}>{r.room.code ? `${r.room.code} · ` : ""}{r.room.name}</Link></h3>
                    <p className="muted">
                      {r.choices.length} choices · {r.chosen} chosen · {r.stale ? "Stale: changed after sign-off" : r.signedAt ? "Signed off" : ready ? "Ready to sign" : "Open items"}
                    </p>
                  </div>
                </div>
                {!ready && !r.signedAt ? (
                  <ul>{r.blockers.map((b) => <li key={b}>{b}</li>)}</ul>
                ) : null}
                <form action={saveRoomSignoff} className="form-grid">
                  <input type="hidden" name="roomId" value={r.room.id} />
                  <label><span>Handoff note</span><textarea name="handoffNote" rows={2} defaultValue={r.handoffNote} placeholder="Anything the GC, designer or owner-rep should carry forward" /></label>
                  <div className="small-button-row">
                    <button className="small-button" type="submit" name="action" value="save">Save note</button>
                    {r.signedAt && !r.stale ? (
                      <button className="small-button" type="submit" name="action" value="reopen">Reopen room</button>
                    ) : (
                      <button className="primary-button" type="submit" name="action" value="sign" disabled={!ready}>Sign off this room</button>
                    )}
                  </div>
                </form>
              </div>
            );
          })}
        </section>
      ))}
    </>
  );
}
