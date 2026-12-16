import Link from "next/link";

// Phase names of the original application's build checklist (generic, not house data).
const PHASES = [
  "Foundation, Auth, Security & Deployment",
  "Project Master Data & Setup",
  "Plans, Floors, Rooms & Location Matrix",
  "GC Estimate & Scope Reconciliation",
  "Owner Budget Engine",
  "Room Finish & Selection Matrix",
  "Vendors, Bids & Quote Management",
  "Procurement, Purchase Orders & Deliveries",
  "Construction Schedule & Critical Path",
  "RFIs, Submittals, Decisions & Approvals",
  "Change Orders & Contract Changes",
  "Invoices, Payments & Cash Control",
  "Daily Site Log, Photos, Inspections & Punch",
  "Documents, Drawing Revisions & Version Control",
  "Dashboards, Reporting & Owner Alerts",
  "Mobile / On-Site Owner's Rep Workflow",
  "Spreadsheet Import & Data Mapping",
  "Spreadsheet Export, Templates & Round-Trip Bridge",
  "Audit Trail & Accountability",
  "Notifications & Alerts",
  "Collaboration, Mentions & Assignments",
  "Reliability, Data Integrity & Performance",
  "Final QA, Bug Bash, User Acceptance & Release",
];

export default function BuildPlanPage() {
  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">APPLICATION BUILD CONTROL</p>
        <h1>Master build checklist</h1>
        <p className="muted">One phase at a time. Finish the active phase, then move forward. Final bug bash is its own release phase.</p>
        <div className="actions">
          <Link className="small-button" href="/admin/health">Reliability Center</Link>
        </div>
      </header>
      <section className="phase-stack">
        {PHASES.map((name, i) => (
          <article key={name} className="phase-card">
            <div className="phase-summary-top">
              <span className="phase-number">{String(i + 1).padStart(2, "0")}</span>
              <h2>{name}</h2>
            </div>
          </article>
        ))}
      </section>
    </>
  );
}
