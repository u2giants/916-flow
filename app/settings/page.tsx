import Link from "next/link";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { saveProjectProfile } from "@/components/overview/actions";

const c = (n: string) => `settings-module__TEteKW__${n}`;
const STATUSES = ["Preconstruction", "Active Construction", "On Hold", "Closeout", "Complete"];
const RESPONSIBILITIES = ["General Contractor", "Owner", "Owner's Representative", "Architect", "Designer", "Engineer", "Vendor / Supplier", "Consultant"];

export default async function SettingsPage() {
  const project = await requireProject();
  const db = await getDb();
  const codes = await db.select().from(schema.costCodes).where(eq(schema.costCodes.projectId, project.id));
  const s = (project.settings ?? {}) as Record<string, string | null | undefined>;
  const phase = project.phase ?? "Preconstruction";
  const statusOptions = STATUSES.includes(phase) ? STATUSES : [phase, ...STATUSES];
  const defaultResp = s.defaultScopeResponsibility ?? "General Contractor";
  const respOptions = RESPONSIBILITIES.includes(defaultResp) ? RESPONSIBILITIES : [defaultResp, ...RESPONSIBILITIES];

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">PROJECT MASTER DATA</p>
        <h1>Project settings</h1>
        <p className="muted">Project identity, team, defaults, cost codes and milestone control.</p>
        <nav className={c("actions")}>
          <a className="small-button" href="#project">Project profile</a>
          <a className="small-button" href="#defaults">Project defaults</a>
          <a className="small-button" href="#team">Team &amp; access</a>
          <a className="small-button" href="#cost-codes">Cost codes</a>
        </nav>
      </header>

      <section id="project" className={c("panel")}>
        <h2>Project profile</h2>
        <p className="muted">These values become the canonical identity of the project across the app.</p>
        <form action={saveProjectProfile} className={c("compactForm")}>
          <label className={c("field")}><span>Project name</span><input name="name" required defaultValue={project.name} /></label>
          <label className={c("field")}><span>Short name</span><input name="shortName" defaultValue={project.shortName ?? ""} /></label>
          <label className={c("field")}><span>Status</span>
            <select name="phase" defaultValue={phase}>{statusOptions.map((p) => <option key={p}>{p}</option>)}</select>
          </label>
          <label className={c("field")}><span>Owner</span><input name="ownerName" defaultValue={project.ownerName ?? ""} /></label>
          <label className={c("field")}><span>Street address</span><input name="address" defaultValue={project.address ?? ""} /></label>
          <label className={c("field")}><span>Project type</span>
            <select name="projectType" defaultValue={s.projectType ?? "Renovation"}><option>Renovation</option><option>New Build</option></select>
          </label>
          <label className={c("field")}><span>City</span><input name="city" defaultValue={project.city ?? ""} /></label>
          <label className={c("field")}><span>State</span><input name="state" defaultValue={project.state ?? ""} /></label>
          <label className={c("field")}><span>Postal code</span><input name="postalCode" defaultValue={s.postalCode ?? ""} /></label>
          <label className={c("field")}><span>Start date</span><input type="date" name="startDate" defaultValue={project.startDate ?? ""} /></label>
          <label className={c("field")}><span>Target completion</span><input type="date" name="targetCompletion" defaultValue={project.targetCompletion ?? ""} /></label>
          <label className={c("field")}><span>Project notes</span><textarea name="notes" defaultValue={s.notes ?? ""} placeholder="Overall project notes, constraints and context" /></label>
          <div id="defaults">
            <h2>Project defaults &amp; assumptions</h2>
            <p className="muted">Defaults are starting assumptions only; later financial modules can override them at line-item level.</p>
            <label className={c("field")}><span>Sales tax %</span><input type="number" step="any" name="taxRatePercent" defaultValue={s.taxRatePercent ?? ""} /></label>
            <label className={c("field")}><span>Contingency %</span><input type="number" step="any" name="contingencyPercent" defaultValue={s.contingencyPercent ?? ""} /></label>
            <label className={c("field")}><span>Default markup %</span><input type="number" step="any" name="defaultMarkupPercent" defaultValue={s.defaultMarkupPercent ?? ""} /></label>
            <label className={c("field")}><span>Default responsibility</span>
              <select name="defaultScopeResponsibility" defaultValue={defaultResp}>{respOptions.map((r) => <option key={r}>{r}</option>)}</select>
            </label>
            <label className={c("field")}><span>Timezone</span><input name="timezone" defaultValue={s.timezone ?? "America/New_York"} /></label>
            <label className={c("field")}><span>Key assumptions</span><textarea name="keyAssumptions" defaultValue={s.keyAssumptions ?? ""} placeholder="Assumptions the owner team should not lose track of" /></label>
          </div>
          <div className={c("actions")}>
            <button className={c("saveButton")} type="submit">Save project profile</button>
          </div>
        </form>
      </section>

      <section id="organization" className={c("panel")}>
        <h2>Organization settings</h2>
        <p className="muted">The owner-side entity that can ultimately contain multiple projects.</p>
        <p>Owner: {project.ownerName ?? "Not set"}</p>
      </section>

      <section id="team" className={c("panel")}>
        <h2>Team &amp; access</h2>
        <p className="muted">People with access to this house are managed on the user management page.</p>
        <Link className="small-button" href="/admin/users">User Management</Link>
      </section>

      <section id="cost-codes" className={c("panel")}>
        <h2>Cost codes</h2>
        <p className="muted">Codes are imported from Data Bridge. {codes.length} on this house.</p>
        <div className="table-wrap">
          {codes.length === 0 ? (
            <div className="empty-card">No cost codes yet. Budget and GC estimate imports create them.</div>
          ) : (
            <table>
              <thead><tr><th>Code</th><th>Name</th><th>Division</th></tr></thead>
              <tbody>{codes.map((k) => <tr key={k.id}><td>{k.code}</td><td>{k.name}</td><td>{k.division ?? "—"}</td></tr>)}</tbody>
            </table>
          )}
        </div>
      </section>
    </>
  );
}
