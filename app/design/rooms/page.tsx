import Link from "next/link";
import { requireProject } from "@/lib/project";
import { fmtMoney, getRoomCards } from "@/lib/queries/explore";

const c = (n: string) => `client-module__BdRMNW__${n}`;

export default async function RoomsPage() {
  const project = await requireProject();
  const { cards, levels } = await getRoomCards(project.id);

  const groups = new Map<string, typeof cards>();
  for (const card of cards) {
    const key = card.level ?? "Unassigned";
    groups.set(key, [...(groups.get(key) ?? []), card]);
  }
  const ordered = [...groups.entries()].sort(([a], [b]) => {
    const oa = levels.find((l) => l.name === a)?.sortOrder ?? 999;
    const ob = levels.find((l) => l.name === b)?.sortOrder ?? 999;
    return oa - ob || a.localeCompare(b);
  });

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">Rooms</p>
          <h1>Explore the house by room.</h1>
          <p className="muted">Each space has its own simple checklist, budget status, and place for ideas.</p>
        </div>
        <div>
          <Link className="small-button" href="/locations">Locations</Link>
        </div>
      </section>

      {cards.length === 0 ? (
        <div className="empty-card">No rooms yet. Load the rooms sheet in <Link href="/data">Data Bridge</Link> or add locations on the <Link href="/locations">Locations</Link> page.</div>
      ) : (
        <div>
          {ordered.map(([level, list]) => (
            <section className={c("floorBlock")} key={level}>
              <h2 className={c("floorTitle")}>{level}</h2>
              <div className={c("roomGrid")}>
                {list.map((r) => (
                  <Link className={c("roomCard")} href={`/design/room/${r.id}`} key={r.id}>
                    <div className={c("roomTop")}>
                      <span className={c("roomBadge")}>{r.code ?? "—"}</span>
                      <span className={c("roomMeta")}>{r.chosen} / {r.total} chosen</span>
                    </div>
                    <h3>{r.name}</h3>
                    <dl>
                      <dt>Known budget</dt><dd>{fmtMoney(r.knownBudget)}</dd>
                      <dt>Need budget</dt><dd>{r.needBudget}</dd>
                    </dl>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
