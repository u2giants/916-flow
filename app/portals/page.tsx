import Link from "next/link";
import { requireProject } from "@/lib/project";

// Portal records (tokens, intake uploads) belong to a module that is not built yet.
// This page shows the empty register so the navigation works; nothing is stored here.
export default async function PortalsPage() {
  await requireProject();
  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">EXTERNAL ACCESS</p>
        <h1>Client &amp; vendor portals</h1>
        <p className="muted">Persistent external workspaces with one rule: nothing appears unless an internal user explicitly shares that record.</p>
        <div className="actions">
          <Link className="small-button" href="/rfqs">RFQs</Link>
          <Link className="small-button" href="/procurement">Procurement</Link>
        </div>
      </header>

      <section className="panel">
        <h2>Create portal</h2>
        <p className="muted">Client portals are project-scoped. Vendor portals are additionally pinned to one vendor identity.</p>
        <p className="muted">Portal creation is not available yet. The portal store is not built in this module.</p>
        <button className="primary-button" type="button" disabled>Create scoped portal</button>
      </section>

      <section className="panel">
        <h2>External intake queue</h2>
        <p className="muted">Vendor uploads are evidence first. Promotion into Field Photos, Invoices or Submittals is a separate internal action.</p>
        <div className="empty-card">No external submissions yet.</div>
      </section>

      <section className="panel">
        <h2>Portal register</h2>
        <p className="muted">Tokens are never stored in clear text. Rotating a link invalidates the prior token immediately.</p>
        <div className="empty-card">No portals have been created for this house.</div>
      </section>
    </>
  );
}
