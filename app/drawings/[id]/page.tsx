import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProject } from "@/lib/project";
import { APPROVAL_STATUSES, getSheetDetail, ISSUE_PURPOSES, PLAN_REFERENCE_TYPES } from "@/lib/queries/explore";
import { addSheetRevision, linkPlan } from "@/components/explore/actions";

const c = (n: string) => `drawings-module__rE5L9a__${n}`;

export default async function DrawingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const project = await requireProject();
  const { id } = await params;
  const d = await getSheetDetail(project.id, id);
  if (!d) notFound();
  const { sheet, revisions, current, roomLinks, rooms } = d;
  const isPdf = current?.mimeType === "application/pdf" || current?.fileName?.toLowerCase().endsWith(".pdf");
  const isImage = current?.mimeType?.startsWith("image/");

  return (
    <>
      <section className={c("hero")}>
        <div>
          <p className="eyebrow">CONTROLLED DRAWING · {sheet.sheetNumber}</p>
          <h1>{sheet.title}</h1>
          <p className="muted">{sheet.discipline ?? "No discipline"} · Stable sheet ID {sheet.id.slice(0, 8)} · {current ? `Current revision ${current.revisionLabel ?? "—"}` : "No revision yet"}</p>
        </div>
        <div className={c("heroActions")}>
          <Link className="small-button" href="/drawings">All drawings</Link>
        </div>
      </section>

      <section className={c("viewerLayout")}>
        <div className={c("section")}>
          <div className={c("sectionHeader")}><h2>Sheet viewer</h2></div>
          {current?.filePath && isPdf ? (
            <iframe src={current.filePath} title={`${sheet.sheetNumber} viewer`} style={{ width: "100%", height: 720, border: 0 }} />
          ) : current?.filePath && isImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={current.filePath} alt={`${sheet.sheetNumber} ${sheet.title}`} style={{ maxWidth: "100%" }} />
          ) : current?.filePath ? (
            <p><a href={current.filePath}>Download {current.fileName ?? "file"}</a></p>
          ) : (
            <div className={c("fileMissing")}>Viewer unavailable until the controlled file is uploaded.</div>
          )}
        </div>

        <div className={c("metaBlock")}>
          <h3>Sheet control</h3>
          <dl className={c("metaList")}>
            <dt>Sheet</dt><dd>{sheet.sheetNumber}</dd>
            <dt>Drawing set</dt><dd>{sheet.drawingSet ?? "—"}</dd>
            <dt>Discipline</dt><dd>{sheet.discipline ?? "—"}</dd>
            <dt>Current purpose</dt><dd>{current?.issuePurpose ?? "—"}</dd>
            <dt>Approval</dt><dd>{current?.approvalStatus ?? "—"}</dd>
          </dl>
          {sheet.notes && <p className="muted">{sheet.notes}</p>}
        </div>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}><h2>Revision history</h2><span className="count-pill">{revisions.length}</span></div>
        {revisions.length === 0 ? <div className={c("emptyState")}>No revisions uploaded yet.</div> : (
          <div className="table-wrap"><table><thead><tr><th>Revision</th><th>Date</th><th>Purpose</th><th>Approval</th><th>File</th><th>Status</th></tr></thead><tbody>
            {revisions.map((r) => (
              <tr key={r.id}>
                <td>{r.revisionLabel ?? "—"}</td>
                <td>{r.revisionDate ?? "—"}</td>
                <td>{r.issuePurpose ?? "—"}</td>
                <td>{r.approvalStatus ?? "—"}</td>
                <td>{r.filePath ? <a href={r.filePath}>{r.fileName}</a> : "Metadata only"}</td>
                <td><span className={`status-token ${r.isCurrent ? "current" : "superseded"}`}>{r.isCurrent ? "Current" : "Superseded"}</span></td>
              </tr>
            ))}
          </tbody></table></div>
        )}
        <form action={addSheetRevision} className={c("filters")}>
          <input type="hidden" name="sheet_id" value={sheet.id} />
          <input name="revision_label" placeholder="Revision label" />
          <input name="revision_date" type="date" />
          <select name="issue_purpose" defaultValue="Reference">{ISSUE_PURPOSES.map((p) => <option key={p}>{p}</option>)}</select>
          <select name="approval_status" defaultValue="Not Required">{APPROVAL_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
          <input name="notes" placeholder="What changed in this revision" />
          <input name="file" type="file" required accept="application/pdf,image/*" />
          <button className="primary-button" type="submit">Upload new revision</button>
        </form>
        <p className="muted">The new file becomes current; the previous revision stays on record as superseded.</p>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}><h2>Linked rooms</h2><span className="count-pill">{roomLinks.length}</span></div>
        {roomLinks.length === 0 ? <div className={c("emptyState")}>No rooms linked to this sheet yet.</div> : (
          <ul className={c("simpleList")}>
            {roomLinks.map((l) => (
              <li key={l.id}><Link href={`/locations/${l.roomId}`}>{l.room?.code ?? ""} · {l.room?.name}</Link> · {l.referenceType}{l.detailReference ? ` · ${l.detailReference}` : ""}</li>
            ))}
          </ul>
        )}
        <form action={linkPlan} className={c("filters")}>
          <input type="hidden" name="sheet_id" value={sheet.id} />
          <select name="room_id" required defaultValue="">
            <option value="" disabled>Link to room…</option>
            {rooms.map((r) => <option key={r.id} value={r.id}>{r.code ?? ""} · {r.name}</option>)}
          </select>
          <select name="reference_type" defaultValue="plan">{PLAN_REFERENCE_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
          <input name="detail_reference" placeholder="Detail ref, e.g. 3/A201" />
          <button className="small-button" type="submit">Link room</button>
        </form>
      </section>
    </>
  );
}
