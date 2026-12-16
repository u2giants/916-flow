import Link from "next/link";
import { requireProject } from "@/lib/project";

export default async function TakeoffPage() {
  await requireProject();
  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">QUANTITY CONTROL</p>
          <h1>Graphical Takeoff Workspace</h1>
          <p className="muted">Measure controlled drawings, verify quantity provenance, compare owner vs GC takeoff and hand trusted quantities into Estimate or Procurement.</p>
        </div>
      </header>
      <section className="panel">
        <div className="panel-title"><div><h2>Where to go next</h2></div></div>
        <div className="form-grid">
          <Link className="small-button" href="/drawings">Controlled Drawings</Link>
          <Link className="small-button" href="/takeoff/review">Review &amp; Estimate</Link>
          <Link className="small-button" href="/scope">Estimates</Link>
          <Link className="small-button" href="/procurement">Procurement</Link>
        </div>
        <p className="muted">The drawing canvas is not part of this rebuild. Measure on the drawing set and record the verified quantity on the review page.</p>
      </section>
    </>
  );
}
