import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProject } from "@/lib/project";
import { fmtMoney, getRoomDetail, isResolvedSelection } from "@/lib/queries/explore";
import { saveHandoffNote, signOffRoom } from "@/components/explore/actions";

const c = (n: string) => `handoff-module__CgG2yG__${n}`;

export default async function RoomHandoffPage({ params }: { params: Promise<{ id: string }> }) {
  const project = await requireProject();
  const { id } = await params;
  const d = await getRoomDetail(project.id, id);
  if (!d) notFound();
  const { room, blockers, openBlockers, reviews, finishItems, procurementItems, scheduleTasks, signoff, knownBudget } = d;
  const signedOff = !!signoff?.signedOffAt;
  const canSignOff = openBlockers.length === 0 && !signedOff;

  return (
    <>
      <div className={c("breadcrumbs")}>
        <Link href="/design/rooms">Rooms</Link> <span>/</span>
        <Link href={`/design/room/${room.id}`}>{room.name}</Link> <span>/</span> <span>Handoff</span>
      </div>

      <section className={c("hero")}>
        <div className={c("heroCopy")}>
          <p className="eyebrow">{room.code ?? "—"} · ROOM HANDOFF</p>
          <h1>{room.name}</h1>
          <p className="muted">{signedOff ? `Signed off ${signoff!.signedOffAt!.toLocaleString("en-US", { timeZone: "America/New_York", timeZoneName: "short" })}` : `${openBlockers.length} blocker(s) open. HomeBuild will not sign the room while any remain.`}</p>
        </div>
        <div className={c("heroStats")}>
          <Link className="small-button" href={`/design/room/${room.id}`}>Open room</Link>
          <Link className="small-button" href={`/locations/${room.id}`}>Open location</Link>
        </div>
      </section>

      <section className={c("panel")}>
        <div className={c("panelHead")}><h2>Sign-off blockers</h2></div>
        <div className={c("checkList")}>
          {blockers.map((b) => (
            <div className={c("checkRow")} key={b.key}>
              <span className={b.ok ? c("good") : c("bad")}>{b.ok ? "Clear" : "Blocked"}</span>
              <span>{b.label}{!b.ok && b.count ? ` · ${b.count} open` : ""}</span>
            </div>
          ))}
        </div>
      </section>

      <section className={c("panel")}>
        <div className={c("panelHead")}><h2>Review after sign-off</h2></div>
        <p className="muted">These stay visible for follow-through, and do not block design sign-off.</p>
        <div className={c("simpleList")}>
          {reviews.map((r) => (
            <div className={c("tableRow")} key={r.label}><span>{r.label}</span><strong>{r.count}</strong></div>
          ))}
        </div>
      </section>

      <section className={c("twoCol")}>
        <div className={c("panel")}>
          <div className={c("panelHead")}><h2>Final room choices</h2></div>
          {finishItems.length === 0 ? <div className={c("empty")}>No finish items recorded for this room.</div> : (
            <div className="table-wrap"><table><thead><tr><th>Item</th><th>Category</th><th>Status</th><th className="numeric">Allowance</th></tr></thead><tbody>
              {finishItems.map((f) => (
                <tr key={f.id}>
                  <td>{f.itemName ?? f.product ?? "—"}</td><td>{f.category}</td>
                  <td>{isResolvedSelection(f.status) ? "Resolved" : "To choose"}</td>
                  <td className="numeric">{fmtMoney(f.budgetAllowance == null ? null : Number(f.budgetAllowance))}</td>
                </tr>
              ))}
            </tbody></table></div>
          )}
        </div>
        <div className={c("panel")}>
          <div className={c("panelHead")}><h2>Construction follow-through</h2></div>
          <p className="muted">Design sign-off does not mean everything is bought or scheduled. Known budget here: {fmtMoney(knownBudget)}.</p>
          <div className={c("simpleList")}>
            <div className={c("tableRow")}><span>Procurement items</span><strong>{procurementItems.length}</strong></div>
            <div className={c("tableRow")}><span>Schedule tasks</span><strong>{scheduleTasks.length}</strong></div>
          </div>
        </div>
      </section>

      <section className={c("panel")}>
        <div className={c("panelHead")}><h2>Handoff note</h2></div>
        <form action={saveHandoffNote} className={c("noteForm")}>
          <input type="hidden" name="room_id" value={room.id} />
          <label>Handoff note
            <textarea name="handoff_note" defaultValue={signoff?.handoffNote ?? ""} placeholder="Anything the GC, designer or owner-rep should carry forward with this room package…" />
          </label>
          <button className={c("secondaryButton")} type="submit">Save note</button>
        </form>
      </section>

      <section className={c("panel")}>
        <div className={c("panelHead")}><h2>Sign off this room</h2></div>
        <p className="muted">Sign-off records the current room package. It is only possible when every blocker is clear.</p>
        <form action={signOffRoom}>
          <input type="hidden" name="room_id" value={room.id} />
          <button className={c("primaryButton")} type="submit" disabled={!canSignOff}>
            {signedOff ? "Signed off" : canSignOff ? "Sign off room" : `Clear ${openBlockers.length} blocker(s) first`}
          </button>
        </form>
      </section>
    </>
  );
}
