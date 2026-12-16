import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProject } from "@/lib/project";
import {
  APPROVAL_STATUSES, DOCUMENT_FOLDERS, DOCUMENT_STATUSES, DOCUMENT_TYPES, FOLDER_LABEL, getDocumentDetail, ISSUE_PURPOSES,
} from "@/lib/queries/explore";
import { addDocumentRevision, saveDocumentIdentity, saveDocumentRooms } from "@/components/explore/actions";

const c = (n: string) => `documents-module__YPqNtq__${n}`;

export default async function DocumentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const project = await requireProject();
  const { id } = await params;
  const d = await getDocumentDetail(project.id, id);
  if (!d) notFound();
  const { doc, versions, current, roomLinks, rooms, trail } = d;
  const taggedIds = new Set(roomLinks.filter((l) => l.relationshipType === "Tagged").map((l) => l.roomId));

  return (
    <>
      <section className={c("hero")}>
        <div>
          <p className="eyebrow">{doc.documentNumber ?? "No document no."} · {FOLDER_LABEL[doc.folder] ?? doc.folder}</p>
          <h1>{doc.title}</h1>
          <p className="muted">{doc.documentType ?? "Document"}{doc.discipline ? ` · ${doc.discipline}` : ""} · {versions.length} retained version(s)</p>
        </div>
        <div className={c("heroActions")}>
          <Link className="small-button" href="/documents">Back to documents</Link>
        </div>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}><h2>Current authoritative copy</h2></div>
        {current ? (
          <div className={c("card")}>
            <p><strong>{current.revisionLabel ?? "Unnumbered revision"}</strong> · {current.documentDate ?? "No date"} · {current.issuePurpose ?? "—"} · {current.approvalStatus ?? "—"}</p>
            {current.filePath ? (
              <p><a className={c("link")} href={current.filePath}>{current.fileName}</a></p>
            ) : (
              <div className={c("filePlaceholder")}>No file attached to this revision yet. Upload a revision below to add the file.</div>
            )}
          </div>
        ) : <div className="empty-card">No current revision.</div>}
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}><h2>Issue new revision</h2></div>
        <p className="muted">The new upload becomes current and the prior version is automatically stamped superseded.</p>
        <form action={addDocumentRevision} className={c("formGrid")}>
          <input type="hidden" name="document_id" value={doc.id} />
          <label>Revision<input name="revision" placeholder="Rev 1 / Addendum 2" /></label>
          <label>Issue / revision date<input name="document_date" type="date" /></label>
          <label>Issue purpose
            <select name="issue_purpose" defaultValue="Reference">{ISSUE_PURPOSES.map((p) => <option key={p}>{p}</option>)}</select>
          </label>
          <label>Approval status
            <select name="approval_status" defaultValue="Not Required">{APPROVAL_STATUSES.map((a) => <option key={a}>{a}</option>)}</select>
          </label>
          <label>Private file<input name="file" type="file" /></label>
          <label className={c("span2")}>Document notes<textarea name="notes" placeholder="What changed in this revision" /></label>
          <div className={c("actions") + " " + c("span2")}><button className="primary-button" type="submit">New revision</button></div>
        </form>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}><h2>Version history</h2></div>
        <p className="muted">The register identity stays stable while every file revision remains permanent and auditable.</p>
        <div className="table-wrap"><table><thead><tr><th>Version</th><th>Revision</th><th>Date</th><th>Purpose</th><th>Approval</th><th>Source file</th><th>Status</th></tr></thead><tbody>
          {versions.map((v) => (
            <tr key={v.id}>
              <td>v{v.versionNo}</td>
              <td>{v.revisionLabel ?? "—"}</td>
              <td>{v.documentDate ?? "—"}</td>
              <td>{v.issuePurpose ?? "—"}</td>
              <td>{v.approvalStatus ?? "—"}</td>
              <td>{v.filePath ? <a href={v.filePath}>{v.fileName}</a> : "Metadata only"}</td>
              <td><span className={`status-token ${v.isCurrent ? "current" : "superseded"}`}>{v.isCurrent ? "Current" : "Superseded"}</span></td>
            </tr>
          ))}
        </tbody></table></div>
      </section>

      <section className={c("grid")}>
        <div className={c("section")}>
          <div className={c("sectionHeader")}><h2>Document identity</h2></div>
          <p className="muted">Stable metadata shared across all revisions.</p>
          <form action={saveDocumentIdentity} className={c("formGrid")}>
            <input type="hidden" name="id" value={doc.id} />
            <label>Title<input name="title" required defaultValue={doc.title} /></label>
            <label>Document number<input name="document_number" defaultValue={doc.documentNumber ?? ""} /></label>
            <label>Category folder
              <select name="category" defaultValue={doc.folder}>{DOCUMENT_FOLDERS.map((f) => <option key={f.code} value={f.code}>{f.label}</option>)}</select>
            </label>
            <label>Document type
              <select name="document_type" defaultValue={doc.documentType ?? "Other"}>{DOCUMENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
            </label>
            <label>Discipline<input name="discipline" defaultValue={doc.discipline ?? ""} /></label>
            <label>Register status
              <select name="status" defaultValue={doc.status}>{DOCUMENT_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
            </label>
            <label className={c("span2")}>Notes<textarea name="notes" defaultValue={doc.notes ?? ""} /></label>
            <div className={c("actions") + " " + c("span2")}><button className="primary-button" type="submit">Save identity</button></div>
          </form>
        </div>

        <div className={c("section")}>
          <div className={c("sectionHeader")}><h2>Room tags</h2></div>
          <p className="muted">Tag this document to every room it governs. Links of other types are kept.</p>
          <form action={saveDocumentRooms}>
            <input type="hidden" name="document_id" value={doc.id} />
            <select name="room_ids" multiple size={8} defaultValue={[...taggedIds]}>
              {rooms.map((r) => <option key={r.id} value={r.id}>{r.code ?? ""} · {r.name}</option>)}
            </select>
            <p className="muted">Multi-select with Ctrl/Cmd or Shift.</p>
            <button className="small-button" type="submit">Save tags</button>
          </form>
          {roomLinks.length > 0 && (
            <ul className={c("simpleList")}>
              {roomLinks.map((l) => <li key={l.id}><Link href={`/locations/${l.roomId}`}>{l.room?.code ?? ""} · {l.room?.name}</Link> · {l.relationshipType ?? "Linked"}</li>)}
            </ul>
          )}
        </div>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}><h2>Document audit trail</h2></div>
        <p className="muted">Registration, uploads, supersession and approval changes remain timestamped against this document.</p>
        {trail.length === 0 ? <div className="empty-card">No audit events recorded yet.</div> : (
          <ul className={c("timeline")}>
            {trail.map((t) => (
              <li key={t.id}>{t.createdAt.toLocaleString("en-US", { timeZone: "America/New_York", timeZoneName: "short" })} · {t.actor} · {t.action}</li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
