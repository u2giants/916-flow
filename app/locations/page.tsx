import Link from "next/link";
import { requireProject } from "@/lib/project";
import { fmtMoney, fmtNum, getLocationMatrix, LOCATION_KINDS } from "@/lib/queries/explore";
import { addLocation, saveLevel, saveRoomType } from "@/components/explore/actions";

const c = (n: string) => `locations-module__fiWH1q__${n}`;

export default async function LocationsPage() {
  const project = await requireProject();
  const { rows, levels, types } = await getLocationMatrix(project.id);

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">PROJECT LOCATION BACKBONE</p>
          <h1>Plans, floors &amp; location matrix</h1>
          <p className="muted">Every budget line, finish, scope item, photo, document and schedule activity resolves back to these locations.</p>
        </div>
        <div className={c("toolbar")}>
          <Link className="small-button" href="/documents">Documents</Link>
          <Link className="small-button" href="/settings">Project settings</Link>
        </div>
      </section>

      <section className={c("metricMini")}>
        <article><span>Levels</span><strong>{levels.length}</strong></article>
        <article><span>Locations</span><strong>{rows.length}</strong></article>
      </section>

      <nav className={c("tabs")}>
        <a className={c("tab")} href="#matrix">Location Matrix</a>
        <a className={c("tab")} href="#levels">Levels</a>
        <a className={c("tab")} href="#types">Room Types</a>
        <a className={c("tab")} href="#add-location">Add Location</a>
      </nav>

      <section className={c("section")} id="matrix">
        <div className={c("sectionHead")}>
          <div>
            <h2>Master location matrix</h2>
            <p>Includes conventional rooms plus stairs, service areas, roof, voids and site/exterior control locations.</p>
          </div>
          <span className="count-pill">{rows.filter((r) => r.active).length} active</span>
        </div>
        {rows.length === 0 ? (
          <div className="empty-card">No locations yet. Load the rooms sheet in <Link href="/data">Data Bridge</Link> or add one below.</div>
        ) : (
          <div className={c("matrixWrap")}>
            <table className={c("matrix")}>
              <thead>
                <tr>
                  <th>Code</th><th>Level</th><th>Location</th><th>Type</th><th>Kind</th><th>Area</th>
                  <th>Plan</th><th>Docs</th><th>Scope</th><th>Budget</th><th>Finishes</th><th>Complete</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td><span className={c("code")}>{r.code ?? "—"}</span></td>
                    <td><span className={c("muted")}>{r.level ?? "—"}</span></td>
                    <td><Link className={c("roomLink")} href={`/locations/${r.id}`}>{r.name}</Link></td>
                    <td>{r.roomType ?? "—"}</td>
                    <td>{r.kind}</td>
                    <td className="numeric">{r.areaSqft != null ? `${fmtNum(r.areaSqft)} SF` : "—"}</td>
                    <td className="numeric">{r.planCount}</td>
                    <td className="numeric">{r.docCount}</td>
                    <td className="numeric">{r.scopeCount}</td>
                    <td className="numeric">{r.budget ? fmtMoney(r.budget) : "$0"}</td>
                    <td className="numeric">{r.finishCount}</td>
                    <td className="numeric">
                      <span className={c("pill") + (r.complete < 100 ? " " + c("warn") : "")}>{r.complete}%</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className={c("body")}>
          <p className={c("footnote")}>
            Completeness checks location code, room type, source reference, plan linkage, applicable area and design intent.
            Site and exterior control locations may stay without a plan link until dedicated drawings arrive.
          </p>
        </div>
      </section>

      <section className={c("section")} id="levels">
        <div className={c("sectionHead")}>
          <div>
            <h2>Level manager</h2>
            <p>Edit floor identity, order, gross area, plan references and notes.</p>
          </div>
        </div>
        <div className={c("body")}>
          <div className={c("floorStack")}>
            {levels.map((l) => {
              const count = rows.filter((r) => (r.level ?? "").toLowerCase() === l.name.toLowerCase()).length;
              return (
                <details className={c("floorCard")} key={l.id}>
                  <summary>
                    <div className={c("floorTitle")}><span className={c("code")}>{l.code}</span><strong>{l.name}</strong></div>
                    <span className={c("floorMeta")}>{count} locations · order {l.sortOrder}</span>
                  </summary>
                  <div className={c("floorEdit")}>
                    <form action={saveLevel} className={c("formGrid")}>
                      <input type="hidden" name="id" value={l.id} />
                      <label>Code<input name="code" required defaultValue={l.code} /></label>
                      <label>Name<input name="name" required defaultValue={l.name} /></label>
                      <label>Order<input name="level_order" type="number" defaultValue={l.sortOrder} /></label>
                      <label>Gross area SF<input name="gross_area_sqft" type="number" step="any" defaultValue={l.grossAreaSqft ?? ""} /></label>
                      <label className={c("span2")}>Plan reference<input name="plan_reference" defaultValue={l.planReference ?? ""} /></label>
                      <label className={c("span2")}>Notes<textarea name="notes" defaultValue={l.notes ?? ""} /></label>
                      <div className={c("actions")}>
                        <label className={c("check")}><input type="checkbox" name="active" defaultChecked={l.active} /> Active</label>
                        <button className={c("primary")} type="submit">Save level</button>
                      </div>
                    </form>
                  </div>
                </details>
              );
            })}
            {levels.length === 0 && <div className="empty-card">No levels yet. Levels appear when rooms are imported, or add one here.</div>}
          </div>
          <details className={c("floorCard")}>
            <summary><div className={c("floorTitle")}><span className={c("code")}>+</span><strong>Add another level</strong></div></summary>
            <div className={c("floorEdit")}>
              <form action={saveLevel} className={c("formGrid")}>
                <label>Code<input name="code" required placeholder="GAR" /></label>
                <label>Name<input name="name" required placeholder="Garage" /></label>
                <label>Order<input name="level_order" type="number" defaultValue={levels.length} /></label>
                <label>Gross area SF<input name="gross_area_sqft" type="number" step="any" /></label>
                <label className={c("span2")}>Plan reference<input name="plan_reference" /></label>
                <label className={c("span2")}>Notes<textarea name="notes" /></label>
                <div className={c("actions")}><button className={c("primary")} type="submit">Add level</button></div>
              </form>
            </div>
          </details>
        </div>
      </section>

      <div className={c("grid2")}>
        <section className={c("section")} id="types">
          <div className={c("sectionHead")}>
            <div>
              <h2>Room type taxonomy</h2>
              <p>Separate taxonomy from individual room names so reports stay consistent.</p>
            </div>
            <span className="count-pill">{types.length}</span>
          </div>
          <div className={c("body")}>
            <div className={c("typeList")}>
              {types.map((t) => (
                <form action={saveRoomType} className={c("miniForm")} key={t.id}>
                  <input type="hidden" name="id" value={t.id} />
                  <label>Name<input name="name" defaultValue={t.name} /></label>
                  <label>Kind
                    <select name="location_kind" defaultValue={t.locationKind}>
                      {LOCATION_KINDS.map((k) => <option key={k}>{k}</option>)}
                    </select>
                  </label>
                  <label>Order<input name="sort_order" type="number" defaultValue={t.sortOrder} /></label>
                  <label className={c("check")}><input type="checkbox" name="requires_area" defaultChecked={t.requiresArea} /> Area</label>
                  <label className={c("check")}><input type="checkbox" name="active" defaultChecked={t.active} /> Active</label>
                  <button className={c("secondary")} type="submit">Save</button>
                </form>
              ))}
              <form action={saveRoomType} className={c("miniForm")}>
                <label>Name<input name="name" placeholder="New room type" required /></label>
                <label>Kind
                  <select name="location_kind" defaultValue="interior">
                    {LOCATION_KINDS.map((k) => <option key={k}>{k}</option>)}
                  </select>
                </label>
                <label>Order<input name="sort_order" type="number" defaultValue={types.length + 1} /></label>
                <label className={c("check")}><input type="checkbox" name="requires_area" /> Area</label>
                <label className={c("check")}><input type="checkbox" name="active" defaultChecked /> Active</label>
                <button className={c("secondary")} type="submit">Add type</button>
              </form>
            </div>
          </div>
        </section>

        <section className={c("section")} id="add-location">
          <div className={c("sectionHead")}>
            <div>
              <h2>Add location</h2>
              <p>Add rooms, sub-areas, stairs, exterior zones, utility areas or other control locations.</p>
            </div>
          </div>
          <div className={c("body")}>
            <form action={addLocation} className={c("formGrid")}>
              <label>Level
                <select name="floor_id" required defaultValue={levels[0]?.id}>
                  {levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </label>
              <label>Location name<input name="name" required /></label>
              <label>Location code<input name="room_number" placeholder="Auto if blank" /></label>
              <label>Room type
                <select name="room_type_id" defaultValue="">
                  <option value="">None</option>
                  {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
              <label>Kind
                <select name="location_kind" defaultValue="interior">
                  {LOCATION_KINDS.map((k) => <option key={k}>{k}</option>)}
                </select>
              </label>
              <label>Area SF<input name="area_sqft" type="number" step="any" /></label>
              <label>Ceiling height FT<input name="ceiling_height_ft" type="number" step="any" /></label>
              <label>Sort order<input name="sort_order" type="number" /></label>
              <label className={c("span2")}>Plan / source reference<input name="source_reference" /></label>
              <label className={c("span2")}>Aliases<input name="aliases" placeholder="Primary Bath, Owner Bath" /></label>
              <label className={c("span2")}>Parent / combined space
                <select name="parent_room_id" defaultValue="">
                  <option value="">None</option>
                  {rows.map((r) => <option key={r.id} value={r.id}>{r.code ?? ""} · {r.name}</option>)}
                </select>
              </label>
              <label className={c("span2")}>Design intent<textarea name="design_intent" /></label>
              <label className={c("span2")}>Notes<textarea name="notes" /></label>
              <label className={c("check")}><input type="checkbox" name="include_in_finish_matrix" /> Include in finish matrix</label>
              <div className={c("actions")}><button className={c("primary")} type="submit">Add location</button></div>
            </form>
          </div>
        </section>
      </div>
    </>
  );
}
