import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { IMPORT_ORDER, TEMPLATES, type ImportType } from "@/lib/import/templates";
import { readRows, runImport } from "@/lib/import/engine";

const c = (n: string) => `data-module__yVKc4a__${n}`;

async function importAction(form: FormData) {
  "use server";
  const project = await requireProject();
  const type = String(form.get("type")) as ImportType;
  const file = form.get("file") as File | null;
  if (!TEMPLATES[type] || !file || file.size === 0) return;
  const rows = await readRows(file.name, await file.arrayBuffer());
  await runImport({ projectId: project.id, type, fileName: file.name, rows, estimateName: String(form.get("estimateName") ?? "") });
  revalidatePath("/", "layout");
}

export default async function DataBridgePage({ searchParams }: { searchParams: Promise<{ module?: string }> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const db = await getDb();
  const runs = await db.select().from(schema.importRuns)
    .where(eq(schema.importRuns.projectId, project.id)).orderBy(desc(schema.importRuns.createdAt)).limit(50);
  const exportType = (IMPORT_ORDER.includes(sp.module as ImportType) ? sp.module : "budget") as ImportType;

  return (
    <>
      <section className={c("hero")}>
        <div>
          <p className="eyebrow">DATA BRIDGE</p>
          <h1>Import, export &amp; spreadsheet bridge</h1>
          <p className="muted">Bring contractor and owner spreadsheets into this house. HomeBuild remains the system of record.</p>
        </div>
        <div className={c("heroActions")}>
          <Link className="small-button" href="/documents">Documents</Link>
          <Link className="small-button" href="/reports">Owner Reports</Link>
        </div>
      </section>

      <section className={c("guardrails")}>
        <article><strong>1 · Rooms first</strong><span>Load the room list so every other sheet can point at rooms by name or code.</span></article>
        <article><strong>2 · Load sheets</strong><span>Budget, estimate, finish schedule, procurement and schedule workbooks.</span></article>
        <article><strong>3 · Validate</strong><span>Bad values and duplicates are skipped and listed, never silently written.</span></article>
        <article><strong>4 · Round trip</strong><span>Exports carry HomeBuild IDs so re-importing updates the same records.</span></article>
      </section>

      <section className={c("panel")} id="import">
        <div className={c("panelHead")}>
          <div>
            <p className="eyebrow">IMPORT</p>
            <h2>Import Excel or CSV</h2>
            <p>Choose the sheet type and upload. Column headers must match the template.</p>
          </div>
          <span className={c("safeBadge")}>No direct overwrite</span>
        </div>
        <form action={importAction} className={c("wizardGrid")}>
          <label>
            Import type
            <select name="type" defaultValue="rooms">
              {IMPORT_ORDER.map((t) => <option key={t} value={t}>{TEMPLATES[t].title}</option>)}
            </select>
          </label>
          <label>
            Spreadsheet
            <input name="file" accept=".xlsx,.csv" type="file" required />
          </label>
          <label>
            Estimate name (GC Estimate only)
            <input name="estimateName" placeholder="e.g. GC Estimate Rev 2" />
          </label>
          <div><button className="primary-button" type="submit">Import</button></div>
        </form>
      </section>

      <section className={c("panel")} id="templates">
        <div className={c("panelHead")}>
          <div>
            <p className="eyebrow">TEMPLATES</p>
            <h2>Download import templates</h2>
            <p>Each workbook has the exact headers and an Instructions sheet.</p>
          </div>
        </div>
        <div className={c("templateGrid")}>
          {IMPORT_ORDER.map((t) => (
            <article key={t} className={c("templateCard")}>
              <div><strong>{TEMPLATES[t].title}</strong><p>{TEMPLATES[t].purpose}</p></div>
              <a className="small-button" href={`/data/templates/${t}`}>Download .xlsx</a>
            </article>
          ))}
        </div>
      </section>

      <section className={c("panel")} id="export">
        <div className={c("panelHead")}>
          <div>
            <p className="eyebrow">LIVE DATA EXPORT</p>
            <h2>Export current records</h2>
            <p>Exports include HomeBuild IDs so a later re-import updates the intended record.</p>
          </div>
        </div>
        <form className={c("wizardGrid")}>
          <label>
            Module
            <select name="module" defaultValue={exportType}>
              {IMPORT_ORDER.map((t) => <option key={t} value={t}>{TEMPLATES[t].title}</option>)}
            </select>
          </label>
          <div><button className="small-button" type="submit">Choose</button></div>
          <div>
            <a className="small-button" href={`/data/export/${exportType}`}>Export Excel</a>{" "}
            <a className="small-button" href={`/data/export/${exportType}?format=csv`}>Export CSV</a>
          </div>
        </form>
      </section>

      <section className={c("panel")} id="history">
        <div className={c("panelHead")}>
          <div>
            <p className="eyebrow">IMPORT HISTORY</p>
            <h2>Import history</h2>
            <p>Validation failures and duplicate skips stay visible after each import.</p>
          </div>
        </div>
        {runs.length === 0 ? (
          <div className="empty-card">No imports yet for this house.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Source</th><th>Type</th><th>Added</th><th>Updated</th><th>Skipped</th><th>Problems</th><th>Date</th></tr></thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td>{r.fileName}</td>
                    <td>{TEMPLATES[r.importType as ImportType]?.title ?? r.importType}</td>
                    <td className="numeric">{r.inserted}</td>
                    <td className="numeric">{r.updated}</td>
                    <td className="numeric">{r.skipped}</td>
                    <td>
                      {(r.errors ?? []).length === 0 ? "—" : (
                        <details><summary>{(r.errors ?? []).length} issue(s)</summary>
                          <ul>{(r.errors ?? []).slice(0, 50).map((e, i) => <li key={i}>{e}</li>)}</ul>
                        </details>
                      )}
                    </td>
                    <td>{r.createdAt.toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
