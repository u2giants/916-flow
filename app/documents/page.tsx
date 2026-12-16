import Link from "next/link";
import { requireProject } from "@/lib/project";
import {
  APPROVAL_STATUSES, DOCUMENT_FOLDERS, DOCUMENT_TYPES, ISSUE_PURPOSES, listDocuments,
} from "@/lib/queries/explore";
import { createDocument } from "@/components/explore/actions";
import { getDb, schema } from "@/lib/db/client";
import { asc, eq } from "drizzle-orm";

const c = (n: string) => `documents-module__YPqNtq__${n}`;

type Search = { q?: string; category?: string; type?: string; purpose?: string; approval?: string; state?: string };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const { rows, total } = await listDocuments(project.id, sp);
  const db = await getDb();
  const rooms = await db.select().from(schema.rooms).where(eq(schema.rooms.projectId, project.id)).orderBy(asc(schema.rooms.code));

  return (
    <>
      <section className={c("hero")}>
        <div>
          <p className="eyebrow">DOCUMENT CONTROL</p>
          <h1>Authoritative project files</h1>
          <p className="muted">One document identity, controlled revisions, and current-for-use status. Searchable links back to rooms and locations.</p>
        </div>
        <div className={c("heroActions")}>
          <Link className="small-button" href="/drawings">Drawings</Link>
          <Link className="small-button" href="/locations">Locations</Link>
        </div>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}><h2>Document register</h2><span className="count-pill">{total} documents</span></div>
        <p className="muted">Search the stable identity, not a loose filename. Opening a record shows every retained revision.</p>

        <div className={c("folderRow")}>
          <Link className={c("folder") + (!sp.category ? " active" : "")} href="/documents">All folders</Link>
          {DOCUMENT_FOLDERS.map((f) => (
            <Link className={c("folder") + (sp.category === f.code ? " active" : "")} href={`/documents?category=${f.code}`} key={f.code}>{f.label}</Link>
          ))}
        </div>

        <form className={c("filters")} method="GET">
          <input type="search" name="q" defaultValue={sp.q ?? ""} placeholder="Search title, document no., discipline, revision…" />
          <select name="category" defaultValue={sp.category ?? ""}>
            <option value="">All folders</option>
            {DOCUMENT_FOLDERS.map((f) => <option key={f.code} value={f.code}>{f.label}</option>)}
          </select>
          <select name="type" defaultValue={sp.type ?? ""}>
            <option value="">All document types</option>
            {DOCUMENT_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
          <select name="purpose" defaultValue={sp.purpose ?? ""}>
            <option value="">All issue purposes</option>
            {ISSUE_PURPOSES.map((p) => <option key={p}>{p}</option>)}
          </select>
          <select name="approval" defaultValue={sp.approval ?? ""}>
            <option value="">All approvals</option>
            {APPROVAL_STATUSES.map((a) => <option key={a}>{a}</option>)}
          </select>
          <select name="state" defaultValue={sp.state ?? ""}>
            <option value="">All states</option>
            <option value="attention">Approval attention</option>
            <option value="missing">Metadata-only / file missing</option>
          </select>
          <button className="small-button" type="submit">Filter</button>
        </form>

        {rows.length === 0 ? (
          <div className="empty-card">
            {total === 0 ? <>No documents yet. Add the first one below, or load workbooks in <Link href="/data">Data Bridge</Link>.</> : "No documents match these filters."}
          </div>
        ) : (
          <div className={c("tableWrap")}>
            <table className={c("table")}>
              <thead>
                <tr>
                  <th>Register</th><th>Document</th><th>Folder</th><th>Type / discipline</th><th>Current revision</th>
                  <th>Purpose</th><th>Approval</th><th>Versions</th><th>File</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.id} className={d.status !== "Active" ? c("supersededRow") : undefined}>
                    <td>{d.documentNumber ?? <span className={c("subtle")}>No document no.</span>}</td>
                    <td><Link className={c("link")} href={`/documents/${d.id}`}>{d.title}</Link></td>
                    <td>{d.folder}</td>
                    <td>{d.documentType ?? "—"}{d.discipline ? ` · ${d.discipline}` : ""}</td>
                    <td>{d.current?.revisionLabel ?? "—"}</td>
                    <td>{d.current?.issuePurpose ?? "—"}</td>
                    <td>{d.current?.approvalStatus ?? "—"}</td>
                    <td>{d.versionCount}</td>
                    <td>{d.current?.filePath ? <a className={c("link")} href={d.current.filePath}>{d.current.fileName}</a> : <span className={c("subtle")}>Metadata only</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}><h2>Controlled upload</h2></div>
        <p className="muted">Creates a new document identity with its first revision. Later revisions are added from the document page.</p>
        <form action={createDocument} className={c("formGrid")}>
          <label>Title<input name="title" required /></label>
          <label>Document number<input name="document_number" placeholder="A-101 / SPEC-08 40 00" /></label>
          <label>Category folder
            <select name="category" defaultValue="OTHER">{DOCUMENT_FOLDERS.map((f) => <option key={f.code} value={f.code}>{f.label}</option>)}</select>
          </label>
          <label>Document type
            <select name="document_type" defaultValue="Other">{DOCUMENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
          </label>
          <label>Discipline<input name="discipline" placeholder="architectural / structural / electrical" /></label>
          <label>Revision<input name="revision" placeholder="Rev 1 / Addendum 2" /></label>
          <label>Issue / revision date<input name="document_date" type="date" /></label>
          <label>Issue purpose
            <select name="issue_purpose" defaultValue="Reference">{ISSUE_PURPOSES.map((p) => <option key={p}>{p}</option>)}</select>
          </label>
          <label>Approval status
            <select name="approval_status" defaultValue="Not Required">{APPROVAL_STATUSES.map((a) => <option key={a}>{a}</option>)}</select>
          </label>
          <label>Private file<input name="file" type="file" /></label>
          <label className={c("span2")}>Rooms / areas
            <select name="room_ids" multiple size={6}>
              {rooms.map((r) => <option key={r.id} value={r.id}>{r.code ?? ""} · {r.name}</option>)}
            </select>
          </label>
          <label className={c("span2")}>Document notes<textarea name="notes" placeholder="Issue notes, coordination context or what changed in this revision" /></label>
          <div className={c("actions") + " " + c("span2")}><button className="primary-button" type="submit">Upload controlled document</button></div>
        </form>
      </section>
    </>
  );
}
