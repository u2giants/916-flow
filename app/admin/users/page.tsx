import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { addUser, saveUser } from "@/components/overview/actions";

const c = (n: string) => `admin-users-module__gXbzkq__${n}`;
const ROLES = ["Owner", "Admin", "Owner's Rep", "Project Manager", "General Contractor", "Architect", "Designer", "Vendor", "Read Only"];

function UserFields({ u }: { u?: { id: string; fullName: string; email: string | null; phone: string | null; title: string | null; companyName: string | null; role: string; financialAccess: boolean; canApprove: boolean; active: boolean } }) {
  return (
    <>
      {u && <input type="hidden" name="id" value={u.id} />}
      <div className={c("formGrid")}>
        <label><span>Full name</span><input name="fullName" required defaultValue={u?.fullName ?? ""} /></label>
        <label><span>Email</span><input type="email" name="email" defaultValue={u?.email ?? ""} /></label>
        <label><span>Phone</span><input name="phone" defaultValue={u?.phone ?? ""} /></label>
        <label><span>Title</span><input name="title" defaultValue={u?.title ?? ""} /></label>
        <label><span>Company</span><input name="companyName" defaultValue={u?.companyName ?? ""} /></label>
        <label><span>Role</span>
          <select name="role" defaultValue={u?.role ?? "Owner"}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
        </label>
      </div>
      <div className={c("checkGroup")}>
        <label><input type="checkbox" name="financialAccess" defaultChecked={u?.financialAccess ?? false} /> <span>Financial access</span></label>
        <label><input type="checkbox" name="canApprove" defaultChecked={u?.canApprove ?? false} /> <span>Can approve</span></label>
        <label><input type="checkbox" name="active" defaultChecked={u?.active ?? true} /> <span>Active project access</span></label>
      </div>
    </>
  );
}

export default async function UsersPage() {
  const project = await requireProject();
  const db = await getDb();
  const users = await db.select().from(schema.projectUsers).where(eq(schema.projectUsers.projectId, project.id));

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">ADMIN · USER MANAGEMENT</p>
        <h1>Users &amp; access</h1>
        <p className="muted">Owner/admin control for project permissions. This rebuild keeps a people directory for this house; it does not sign anyone in.</p>
      </header>

      {users.length === 0 && (
        <div className="empty-card">No people added yet. Add the owner, designer, contractor and other team members below.</div>
      )}

      {users.map((u) => (
        <section key={u.id} className={c("userCard")}>
          <div className={c("userHeader")}>
            <div>
              <h2>{u.fullName}</h2>
              <p className="muted">{u.email ?? "No email"} · {u.role}</p>
            </div>
            <span className={c("activeBadge")}>{u.active ? "Active" : "Inactive"}</span>
          </div>
          <form action={saveUser}>
            <h3>Profile &amp; project permissions</h3>
            <UserFields u={u} />
            <div className={c("actions")}>
              <button className="primary-button" type="submit">Save user &amp; access</button>
            </div>
          </form>
        </section>
      ))}

      <section className={c("userCard")}>
        <h2>Add a person</h2>
        <form action={addUser}>
          <UserFields />
          <div className={c("actions")}>
            <button className="primary-button" type="submit">Add person</button>
          </div>
        </form>
      </section>
    </>
  );
}
