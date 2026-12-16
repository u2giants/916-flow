import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/lib/db/client";
import { PROJECT_COOKIE } from "@/lib/project";

async function createProject(form: FormData) {
  "use server";
  const v = (k: string) => (String(form.get(k) ?? "").trim() || null);
  const name = v("name");
  if (!name) throw new Error("A house name is required.");
  const db = await getDb();
  const [p] = await db.insert(schema.projects).values({
    name, shortName: v("shortName"), address: v("address"), city: v("city"), state: v("state"),
    phase: v("phase") ?? "Preconstruction", ownerName: v("ownerName"),
    startDate: v("startDate"), targetCompletion: v("targetCompletion"), totalBudget: v("totalBudget"),
  }).returning();
  (await cookies()).set(PROJECT_COOKIE, p.id, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect("/data");
}

export default function NewProjectPage() {
  const field = (name: string, label: string, type = "text", required = false) => (
    <label>
      <span>{label}{required ? " *" : ""}</span>
      <input name={name} type={type} required={required} />
    </label>
  );
  return (
    <div >
      <header className="page-heading">
        <p className="eyebrow">New house</p>
        <h1>Set up a house</h1>
        <p className="muted">Create the project, then load its spreadsheets in Data Bridge.</p>
      </header>
      <form action={createProject} className="panel form-grid">
        {field("name", "Project name", "text", true)}
        {field("shortName", "Short name (shown in the top bar)")}
        {field("address", "Street address")}
        {field("city", "City")}
        {field("state", "State")}
        <label>
          <span>Phase</span>
          <select name="phase" defaultValue="Preconstruction">
            {["Planning", "Design", "Preconstruction", "Construction", "Closeout", "Complete"].map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
        {field("ownerName", "Owner")}
        {field("startDate", "Start date", "date")}
        {field("targetCompletion", "Target completion", "date")}
        {field("totalBudget", "Total budget ($)", "number")}
        <div><button className="primary-button" type="submit">Create house</button></div>
      </form>
    </div>
  );
}
