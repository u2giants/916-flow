import Link from "next/link";
import { requireProject } from "@/lib/project";
import { listReleases } from "@/lib/queries/design2";
import { EmptyCard, PageHead } from "@/components/design2/ui";

export default async function ReleasesPage() {
  const project = await requireProject();
  const releases = await listReleases(project.id);
  const current = new Map<string, (typeof releases)[number]>();
  for (const r of releases) {
    const prev = current.get(r.roomId);
    if (!prev || r.revision > prev.revision) current.set(r.roomId, r);
  }

  return (
    <>
      <PageHead eyebrow="Design release register & revision control" title="Issued room packages."
        actions={<Link className="small-button" href="/design/handoff">Room handoff</Link>}>
        Only a room whose package is unchanged since its last release can be issued again. Every issued revision stays on record.
      </PageHead>

      <section className="panel">
        <h2>Current release packages</h2>
        {current.size === 0 ? (
          <EmptyCard title="Nothing has been released yet." href="/design/handoff" label="Go to room handoff">Issue a room from the handoff page once it has no blockers.</EmptyCard>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Room</th><th>Current revision</th><th>Issued</th><th>Summary</th></tr></thead>
              <tbody>
                {[...current.values()].map((r) => (
                  <tr key={r.id}>
                    <td>{r.room?.name ?? "Removed room"}</td>
                    <td>Revision {r.revision}</td>
                    <td>{r.createdAt.toLocaleString("en-US", { timeZone: "America/New_York", timeZoneName: "short" })}</td>
                    <td>{r.summary ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>Revision history</h2>
        <p className="muted">All issued room packages remain addressable even after a newer revision replaces them.</p>
        {releases.length === 0 ? null : (
          <ul>
            {releases.map((r) => (
              <li key={r.id}>{r.room?.name ?? "Removed room"} · Revision {r.revision} · fingerprint {r.fingerprint}</li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
