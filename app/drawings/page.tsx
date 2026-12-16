import Link from "next/link";
import { requireProject } from "@/lib/project";
import { APPROVAL_STATUSES, ISSUE_PURPOSES, listSheets } from "@/lib/queries/explore";
import { createSheet } from "@/components/explore/actions";

const c = (n: string) => `drawings-module__rE5L9a__${n}`;

export default async function DrawingsPage({ searchParams }: { searchParams: Promise<{ q?: string; discipline?: string; availability?: string }> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const { rows, disciplines, total } = await listSheets(project.id, sp);

  return (
    <>
      <section className={c("hero")}>
        <div>
          <p className="eyebrow">CONTROLLED DRAWINGS</p>
          <h1>Current sheets, one stable identity</h1>
          <p className="muted">Open the current-for-use sheet by its permanent identity. Old revisions stay retained and visibly superseded.</p>
        </div>
        <div className={c("heroActions")}>
          <Link className="small-button" href="/documents">Document control</Link>
          <Link className="small-button" href="/design/rooms">Rooms</Link>
        </div>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}>
          <h2>Sheet navigator</h2>
          <span className="count-pill">{total} sheets</span>
        </div>
        <form className={c("filters")} method="GET">
          <input type="search" name="q" defaultValue={sp.q ?? ""} placeholder="Search sheet, title, discipline, drawing set…" />
          <select name="discipline" defaultValue={sp.discipline ?? ""}>
            <option value="">All disciplines</option>
            {disciplines.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select name="availability" defaultValue={sp.availability ?? ""}>
            <option value="">All file states</option>
            <option value="viewer">Viewer ready</option>
            <option value="metadata">Metadata only</option>
          </select>
          <button className="small-button" type="submit">Filter</button>
        </form>

        {rows.length === 0 ? (
          <div className={c("emptyState")}>
            {total === 0 ? <>No sheets yet. Add the first sheet below, or load a drawing register in <Link href="/data">Data Bridge</Link>.</> : "No sheets match these filters."}
          </div>
        ) : (
          <div className={c("sheetGrid")}>
            {rows.map((s) => (
              <Link className={c("card")} href={`/drawings/${s.id}`} key={s.id}>
                <span className="source-badge">{s.sheetNumber}</span>
                <h3>{s.title}</h3>
                <p className="muted">{s.discipline ?? "No discipline"} · {s.drawingSet ?? "No set"}</p>
                <p>Revision {s.current?.revisionLabel ?? "—"} · {s.current?.revisionDate ?? "No date"}</p>
                <p>{s.current?.filePath ? "Viewer ready" : "Metadata only"} · {s.roomCount} room link(s)</p>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className={c("section")}>
        <div className={c("sectionHeader")}><h2>Add a sheet</h2></div>
        <form action={createSheet} className={c("filters")}>
          <input name="sheet_number" required placeholder="Sheet number, e.g. SK-P1" />
          <input name="title" required placeholder="Sheet title" />
          <input name="discipline" placeholder="Discipline" />
          <input name="drawing_set" placeholder="Drawing set" />
          <input name="revision_label" placeholder="Revision label" />
          <input name="revision_date" type="date" />
          <select name="issue_purpose" defaultValue="Reference">
            {ISSUE_PURPOSES.map((p) => <option key={p}>{p}</option>)}
          </select>
          <select name="approval_status" defaultValue="Not Required">
            {APPROVAL_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
          <input name="notes" placeholder="Notes" />
          <input name="file" type="file" accept="application/pdf,image/*" />
          <button className="primary-button" type="submit">Create sheet</button>
        </form>
      </section>
    </>
  );
}
