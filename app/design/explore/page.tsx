import Link from "next/link";
import { requireProject } from "@/lib/project";
import { fmtMoney, getRoomCards } from "@/lib/queries/explore";
import { ZoomStage } from "@/components/explore/ZoomStage";

const c = (n: string) => `zoom-stage-module__dOxfrq__${n}`;
const e = (n: string) => `explore-module__S1Ac9a__${n}`;

/** House → floor → room drill-down, built only from rooms and levels of the current house. */
export default async function InfiniteZoomPage({ searchParams }: { searchParams: Promise<{ floor?: string; room?: string }> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const { cards, levels } = await getRoomCards(project.id);

  const floor = levels.find((l) => l.id === sp.floor) ?? null;
  const room = floor ? cards.find((r) => r.id === sp.room && r.level === floor.name) ?? null : null;
  const floorRooms = floor ? cards.filter((r) => r.level === floor.name) : [];
  const grid = (i: number, cols: number, cell: number) => ({ left: `${(i % cols) * cell + 4}%`, top: `${Math.floor(i / cols) * cell + 6}%` });
  const floorHref = (id: string) => `/design/explore?floor=${id}`;

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">Explore</p>
          <h1>Infinite Zoom · {project.shortName || project.name}</h1>
          <p className="muted">Tap a level to open it, then a room. Zoom controls scale the view; Clean view hides labels.</p>
        </div>
        <div>
          <Link className="small-button" href="/design/rooms">All rooms</Link>
        </div>
      </section>

      <nav className={c("crumbs")} aria-label="Location path">
        <Link href="/design/explore">House</Link>
        {floor && <><span>/</span><Link href={floorHref(floor.id)}>{floor.name}</Link></>}
        {room && <><span>/</span><span>{room.code ?? ""} {room.name}</span></>}
      </nav>

      <div className={e("layout")}>
        <ZoomStage>
          {!floor && (
            <div className={c("canvas")} style={{ position: "relative", width: "100%", minHeight: 520 }}>
              {levels.length === 0 && <div className="empty-card">No levels yet. Load the rooms sheet in Data Bridge.</div>}
              {levels.map((l, i) => {
                const list = cards.filter((r) => r.level === l.name);
                const chosen = list.reduce((s, r) => s + r.chosen, 0);
                const total = list.reduce((s, r) => s + r.total, 0);
                return (
                  <Link key={l.id} href={floorHref(l.id)} className={c("dot") + " " + c("dive")} style={{ position: "absolute", ...grid(i, 3, 30), width: "26%" }}>
                    <span className={c("dotLabel")}><strong>{l.code}</strong> {l.name} · {list.length} rooms · {total ? Math.round((chosen / total) * 100) : 0}% resolved</span>
                  </Link>
                );
              })}
            </div>
          )}
          {floor && !room && (
            <div className={c("canvas")} style={{ position: "relative", width: "100%", minHeight: 620 }}>
              {floorRooms.length === 0 && <div className="empty-card">No rooms on this level.</div>}
              {floorRooms.map((r, i) => (
                <Link key={r.id} href={`/design/explore?floor=${floor.id}&room=${r.id}`} className={c("dot")} style={{ position: "absolute", ...grid(i, 4, 22), width: "19%" }}>
                  <span className={c("dotLabel")}><strong>{r.code ?? ""}</strong> {r.name}</span>
                </Link>
              ))}
            </div>
          )}
          {floor && room && (
            <div className={c("canvas")} style={{ position: "relative", width: "100%", minHeight: 420 }}>
              <div className={e("panel")}>
                <p className="eyebrow">{room.code ?? "—"}</p>
                <h2>{room.name}</h2>
                <p className="muted">{room.chosen} of {room.total} selections resolved · Known budget {fmtMoney(room.knownBudget)} · {room.needBudget} need a price</p>
                <div className="page-heading">
                  <Link className="small-button" href={`/design/room/${room.id}`}>Open room</Link>
                  <Link className="small-button" href={`/design/room/${room.id}/handoff`}>Review handoff</Link>
                </div>
              </div>
            </div>
          )}
        </ZoomStage>
      </div>
      <p className={e("hint")}>Tap any dot to open its level or room.</p>
    </>
  );
}
