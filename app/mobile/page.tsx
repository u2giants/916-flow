import Link from "next/link";
import { requireProject } from "@/lib/project";
import { getDb, schema } from "@/lib/db/client";
import { eq } from "drizzle-orm";
import { MobileSearch, type SearchItem } from "@/components/overview/MobileSearch";

const c = (n: string) => `field-mode-module__ZDUTZG__${n}`;

export default async function MobilePage() {
  const project = await requireProject();
  const db = await getDb();
  const [rooms, tasks] = await Promise.all([
    db.select().from(schema.rooms).where(eq(schema.rooms.projectId, project.id)),
    db.select().from(schema.scheduleTasks).where(eq(schema.scheduleTasks.projectId, project.id)),
  ]);
  const items: SearchItem[] = [
    ...rooms.map((r) => ({ id: r.id, label: `${r.code ? r.code + " · " : ""}${r.name}`, sub: r.level ?? "", href: `/locations/${r.id}` })),
    ...tasks.map((t) => ({ id: t.id, label: t.name, sub: t.taskCode ?? "Schedule", href: "/schedule" })),
  ];
  const roomRows = rooms.filter((r) => r.active).slice(0, 60);

  return (
    <>
      <section className={c("hero")}>
        <p className="eyebrow">FIELD · MOBILE</p>
        <h1>Walk the job. Capture it immediately.</h1>
        <p className="muted">Fast room lookup, field notes, photos, punch, RFI drafts and delivery receiving without digging through desktop tables.</p>
        <nav className={c("actions")}>
          <Link className="small-button" href="/field/control">Today</Link>
          <Link className="small-button" href="/field">Daily Logs &amp; Quality</Link>
          <Link className="small-button" href="/mobile">Mobile</Link>
          <Link className="small-button" href="/offline">Offline field package</Link>
          <a className="small-button" href="#daily">Daily log</a>
          <a className="small-button" href="#photo">Photo</a>
          <a className="small-button" href="#note">Field note</a>
          <a className="small-button" href="#punch">Punch</a>
          <a className="small-button" href="#rfi">RFI draft</a>
          <a className="small-button" href="#delivery">Delivery</a>
        </nav>
      </section>

      <section className={c("section")}>
        <p className="eyebrow">FAST SEARCH</p>
        <h2>Find project records</h2>
        <MobileSearch items={items} placeholder="Room, task, PO, RFI, document…" />
      </section>

      <section className={c("section")}>
        <p className="eyebrow">ROOMS</p>
        <h2>Jump to a room</h2>
        <div className={c("cardList")}>
          {roomRows.length === 0 && <div className={c("empty")}>No rooms yet. Import rooms in <Link href="/data">Data Bridge</Link>.</div>}
          {roomRows.map((r) => (
            <Link key={r.id} className="mobile-room-row" href={`/locations/${r.id}`}>
              <strong>{r.code ? `${r.code} · ` : ""}{r.name}</strong>
              <span className="mobile-room-badges">{r.level ?? "No level"} · Open →</span>
            </Link>
          ))}
        </div>
      </section>

      <section id="daily" className={c("section")}><h2>Daily log</h2><p className="muted">Daily logs are captured in the Field module.</p><div className={c("empty")}>Not tracked yet (field).</div></section>
      <section id="photo" className={c("section")}><h2>Photo</h2><p className="muted">Site photos are captured in the Field module.</p><div className={c("empty")}>Not tracked yet (field).</div></section>
      <section id="note" className={c("section")}><h2>Field note</h2><p className="muted">Field notes are captured in the Field module.</p><div className={c("empty")}>Not tracked yet (field).</div></section>
      <section id="punch" className={c("section")}><h2>Punch</h2><p className="muted">Punch items are captured in the Field module.</p><div className={c("empty")}>Not tracked yet (field).</div></section>
      <section id="rfi" className={c("section")}><h2>RFI draft</h2><p className="muted">RFI drafts are created in the Project Controls module.</p><div className={c("empty")}>Not tracked yet (decisions).</div></section>
      <section id="delivery" className={c("section")}><h2>Delivery</h2><p className="muted">Deliveries are received against procurement records.</p><Link className="small-button" href="/procurement">Procurement</Link></section>
    </>
  );
}
