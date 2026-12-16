import { requireProject } from "@/lib/project";

// Offline package: drawing register and device sync belong to the drawings and field modules.
// Shown here as the empty state until those modules provide controlled drawing sets.
export default async function OfflinePage() {
  await requireProject();
  return (
    <div className="offline-wrap">
      <header className="page-heading">
        <p className="eyebrow">FIELD · OFFLINE</p>
        <h1>Offline field package</h1>
        <p className="muted">Keep selected controlled drawings and field context on this device, and safely queue field records when service drops.</p>
        <p className="muted">Cached read data is not project truth. Queued field captures are pending device data until the server accepts them. Reconnect and sync before relying on them.</p>
      </header>

      <section className="panel">
        <h2>Select current drawings</h2>
        <p className="muted">Selection is by controlled drawing-set identity. The drawing register is not built yet, so there is nothing to select.</p>
        <div className="empty-card">No drawing sets are registered for this house. Drawings are added in the Documents module.</div>
      </section>

      <section className="panel">
        <h2>Create this device&apos;s offline copy</h2>
        <p className="muted">Choose drawings above and sync. Room, schedule and delivery context is included automatically.</p>
        <button className="small-button" type="button" disabled>Refresh live list</button>{" "}
        <button className="primary-button" type="button" disabled>Sync offline copy</button>
      </section>
    </div>
  );
}
