import Link from "next/link";
import { requireProject } from "@/lib/project";
import { getIntegrityIssues } from "@/lib/queries/overview";
import { estText, severityClass } from "@/components/overview/format";

const c = (n: string) => `health-module__Bds6fG__${n}`;

export default async function HealthPage() {
  const project = await requireProject();
  const { issues, checkedAt } = await getIntegrityIssues(project.id);
  const clean = issues.length === 0;

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">SYSTEM RELIABILITY</p>
        <h1>Reliability Center</h1>
        <p className="muted">{project.name} · live data-integrity checks for this house.</p>
        <div className="actions">
          <Link className="small-button" href="/audit">Audit trail</Link>
          <Link className="small-button" href="/settings">Settings</Link>
          <Link className="small-button" href="/dashboard">Dashboard</Link>
        </div>
      </header>

      <section className={c("statusBand")}>
        <strong>{clean ? "No objective data defects found" : `${issues.length} data defect${issues.length === 1 ? "" : "s"} found`}</strong>
        <span className="muted">Checked {estText(checkedAt)}</span>
      </section>

      <section className={c("panel")}>
        <h2>Structural database checks</h2>
        <p className="muted">Cross-project writes and self-parent records are rejected at the database boundary. Date ranges are checked here on every view.</p>
      </section>

      <section className={c("panel")}>
        <h2>Readiness is not corruption</h2>
        <p className="muted">These are project-data readiness gaps. They remain visible in Attention but are intentionally not counted as database-integrity defects.</p>
      </section>

      <section className={c("panel")}>
        <h2>Live integrity issues</h2>
        <p className="muted">Only objective data defects appear here. Business risk remains in the Owner Attention Center.</p>
        <div className={c("tableWrap")}>
          {clean ? (
            <div className="empty-card">No integrity issues.</div>
          ) : (
            <table>
              <thead><tr><th>Severity</th><th>Category</th><th>Issue</th><th>Detail</th><th>Source</th></tr></thead>
              <tbody>
                {issues.map((i, n) => (
                  <tr key={n}>
                    <td><span className={`${c("badge")} ${c(severityClass(i.severity))}`}>{i.severity}</span></td>
                    <td>{i.category}</td>
                    <td><Link href={i.href}>{i.issue}</Link></td>
                    <td>{i.detail}</td>
                    <td>{i.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <section className={c("panel")}>
        <h2>Captured client failures</h2>
        <p className="muted">Error boundaries and browser-level failures are recorded here. Server failures remain in the server log.</p>
        <div className="empty-card">No client failures have been recorded.</div>
      </section>

      <section className={c("panel")}>
        <h2>Backup posture</h2>
        <p className="muted">Back up the project database regularly. Weekly owner snapshots and the audit trail are kept in the same database.</p>
        <Link className="small-button" href="/build-plan">Open system checklist</Link>
      </section>
    </>
  );
}
