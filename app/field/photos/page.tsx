import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { buildLookups, fmtDate, FLOORS } from "@/lib/queries/build";
import { Empty, NoneOpts, Opts } from "@/components/build/ui";
import { uploadSitePhotos } from "@/components/build/actions";

const ROLES = ["progress", "before", "after", "inspection", "delivery", "safety", "closeout", "general"];

export default async function FieldPhotosPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const p = await requireProject();
  const sp = await searchParams;
  const db = await getDb();
  const [lk, photos] = await Promise.all([
    buildLookups(p.id),
    db.select().from(schema.sitePhotos).where(eq(schema.sitePhotos.projectId, p.id)).orderBy(desc(schema.sitePhotos.takenAt)),
  ]);
  const shown = photos.filter((ph) => !sp.role || ph.photoRole === sp.role);
  const roomName = new Map(lk.rooms.map((r) => [r.id, r.name]));
  const roomOpts = lk.rooms.map((r) => ({ id: r.id, label: r.name }));

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">FIELD EVIDENCE</p>
          <h1>Site photo register</h1>
          <p className="muted">Find original project evidence by room, trade, date and related work.</p>
        </div>
        <span className="source-badge">{photos.length} photos</span>
      </header>
      <nav className="workspace-tabs" aria-label="Field views">
        <Link className="workspace-tab" href="/field/control">Today</Link>
        <Link className="workspace-tab" href="/field">Daily Logs &amp; Quality</Link>
        <Link className="workspace-tab" href="/field/observations">Observations</Link>
        <Link className="workspace-tab active" aria-current="page" href="/field/photos">Photos</Link>
      </nav>

      <section className="panel">
        <div className="panel-title"><div><h2>Capture evidence</h2>
          <p className="muted">On a phone, the file control opens the camera when supported. Recorded time is the upload time unless you enter one.</p></div></div>
        <form action={uploadSitePhotos} className="form-grid">
          <label><span>Photo type</span><select name="photo_role" defaultValue="progress"><Opts items={ROLES} /></select></label>
          <label><span>Floor</span><select name="floor"><NoneOpts items={FLOORS.map((f) => ({ id: f, label: f }))} noneLabel="Auto / unassigned" /></select></label>
          <label><span>Room</span><select name="room_id"><NoneOpts items={roomOpts} noneLabel="Unassigned" /></select></label>
          <label><span>Vendor</span><select name="vendor_id"><NoneOpts items={lk.vendors.map((v) => ({ id: v.id, label: v.name }))} noneLabel="Unassigned" /></select></label>
          <label><span>Trade</span><input name="trade" placeholder="Plumbing, framing" /></label>
          <label><span>Recorded photo time</span><input name="taken_at" type="datetime-local" /></label>
          <label className="span-2"><span>Caption for this batch</span><input name="caption" placeholder="What these photos prove or show" /></label>
          <label className="span-2"><span>Photos</span><input name="photos" type="file" accept="image/*" capture="environment" multiple /></label>
          <div><button className="primary-button" type="submit">Upload selected photos</button></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>Recent field photos</h2></div></div>
        <form method="get" className="form-grid">
          <label><span>Type</span><select name="role" defaultValue={sp.role ?? ""}><option value="">All</option><Opts items={ROLES} /></select></label>
          <div><button className="small-button" type="submit">Filter</button></div>
        </form>
        {shown.length === 0 ? <Empty>No photos yet. Upload the first batch above.</Empty> : (
          <div className="metric-grid">
            {shown.map((ph) => (
              <figure key={ph.id} className="metric-card">
                <a href={ph.filePath} target="_blank" rel="noreferrer">
                  {ph.mimeType?.startsWith("image/")
                    ? <img src={ph.filePath} alt={ph.caption ?? ph.fileName} style={{ width: "100%", height: 160, objectFit: "cover" }} />
                    : <span>{ph.fileName}</span>}
                </a>
                <figcaption>
                  <strong>{ph.caption ?? ph.fileName}</strong>
                  <span className="muted">{ph.photoRole} · {ph.roomId ? roomName.get(ph.roomId) ?? "—" : ph.floor ?? "Unassigned"} · {fmtDate(ph.takenAt)}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
