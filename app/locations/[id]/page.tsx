import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProject } from "@/lib/project";
import {
  fmtMoney, getLocationRoom, LOCATION_KINDS, lineBudget, finishNeedsBudget, isResolvedSelection, PLAN_REFERENCE_TYPES,
} from "@/lib/queries/explore";
import { linkDocument, linkPlan, saveLocation } from "@/components/explore/actions";

const c = (n: string) => `locations-module__fiWH1q__${n}`;

export default async function LocationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const project = await requireProject();
  const { id } = await params;
  const data = await getLocationRoom(project.id, id);
  if (!data) notFound();
  const { room, profile, types, levels, planLinks, docLinks, rooms, sheets, documents, kind, checks, complete, finishes, budgets, tasks } = data;

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">{room.code ?? "No code"} · {room.level ?? "No level"}</p>
          <h1>{room.name}</h1>
          <p className="muted">Room-level control page connecting this location to plans, documents, scope, budget and finishes. Completeness {complete}%.</p>
        </div>
        <div className={c("toolbar")}>
          <Link className="small-button" href="/locations">← Location matrix</Link>
          <Link className="small-button" href={`/design/room/${room.id}`}>Design room</Link>
        </div>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHead")}>
          <div>
            <h2>Location profile</h2>
            <p>These fields define how this location behaves throughout the rest of HomeBuild.</p>
          </div>
          <span className="count-pill">{checks.filter((k) => k.ok).length} / {checks.length} checks</span>
        </div>
        <div className={c("body")}>
          <form action={saveLocation} className={c("formGrid")}>
            <input type="hidden" name="id" value={room.id} />
            <label>Level
              <select name="floor_id" defaultValue={levels.find((l) => l.name === room.level)?.id ?? ""}>
                <option value="">—</option>
                {levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </label>
            <label>Location code<input name="room_number" defaultValue={room.code ?? ""} /></label>
            <label>Location name<input name="name" required defaultValue={room.name} /></label>
            <label>Room type
              <select name="room_type_id" defaultValue={types.find((t) => t.name === room.roomType)?.id ?? ""}>
                <option value="">None</option>
                {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <label>Kind
              <select name="location_kind" defaultValue={kind}>
                {LOCATION_KINDS.map((k) => <option key={k}>{k}</option>)}
              </select>
            </label>
            <label>Area SF<input name="area_sqft" type="number" step="any" defaultValue={room.areaSqft ?? ""} /></label>
            <label>Ceiling height FT<input name="ceiling_height_ft" type="number" step="any" defaultValue={profile?.ceilingHeightFt ?? ""} /></label>
            <label>Sort order<input name="sort_order" type="number" defaultValue={room.sortOrder ?? 0} /></label>
            <label>Plan / source reference<input name="source_reference" defaultValue={profile?.sourceReference ?? ""} /></label>
            <label>Aliases<input name="aliases" defaultValue={profile?.aliases ?? ""} /></label>
            <label>Parent / combined space
              <select name="parent_room_id" defaultValue={profile?.parentRoomId ?? ""}>
                <option value="">None</option>
                {rooms.filter((r) => r.id !== room.id).map((r) => <option key={r.id} value={r.id}>{r.code ?? ""} · {r.name}</option>)}
              </select>
            </label>
            <label className={c("span2")}>Design intent<textarea name="design_intent" defaultValue={profile?.designIntent ?? ""} /></label>
            <label className={c("span2")}>Notes<textarea name="notes" defaultValue={room.notes ?? ""} /></label>
            <div className={c("actions")}>
              <label className={c("check")}><input type="checkbox" name="include_in_finish_matrix" defaultChecked={profile?.includeInFinishMatrix ?? false} /> Include in finish matrix</label>
              <label className={c("check")}><input type="checkbox" name="active" defaultChecked={room.active} /> Active</label>
              <button className={c("primary")} type="submit">Save location</button>
            </div>
          </form>
        </div>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHead")}>
          <div>
            <h2>Linked plans</h2>
            <p>Plan, elevation, section and detail references for this location.</p>
          </div>
        </div>
        <div className={c("body")}>
          {planLinks.length === 0 ? <div className="empty-card">No drawing linked yet. Upload sheets on the Drawings page.</div> : (
            <div className={c("sheetList")}>
              {planLinks.map((l) => (
                <div className={c("sheetRow")} key={l.id}>
                  <Link href={`/drawings/${l.sheetId}`}>{l.sheet?.sheetNumber} · {l.sheet?.title}</Link>
                  <span className={c("muted")}>{l.referenceType}{l.detailReference ? ` · ${l.detailReference}` : ""}</span>
                </div>
              ))}
            </div>
          )}
          <form action={linkPlan} className={c("formGrid")}>
            <input type="hidden" name="room_id" value={room.id} />
            <label className={c("span2")}>Plan reference
              <select name="drawing_sheet_id" required defaultValue="">
                <option value="" disabled>Select…</option>
                {sheets.map((s) => <option key={s.id} value={s.id}>{s.sheetNumber} · {s.title}</option>)}
              </select>
            </label>
            <label>Type
              <select name="reference_type" defaultValue="plan">
                {PLAN_REFERENCE_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label>Detail ref<input name="detail_reference" placeholder="e.g. 3/A201" /></label>
            <label className={c("span2")}>Notes<input name="notes" /></label>
            <div className={c("actions")}><button className={c("primary")} type="submit">Link plan</button></div>
          </form>
        </div>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHead")}>
          <div>
            <h2>Linked documents</h2>
            <p>Existing project documents associated with this location.</p>
          </div>
        </div>
        <div className={c("body")}>
          {docLinks.length === 0 ? <div className="empty-card">No documents linked yet.</div> : (
            <div className={c("sheetList")}>
              {docLinks.map((l) => (
                <div className={c("sheetRow")} key={l.id}>
                  <Link href={`/documents/${l.documentId}`}>{l.document?.title}</Link>
                  <span className={c("muted")}>{l.relationshipType ?? "Linked"}</span>
                </div>
              ))}
            </div>
          )}
          <form action={linkDocument} className={c("formGrid")}>
            <input type="hidden" name="room_id" value={room.id} />
            <label className={c("span2")}>Document
              <select name="document_id" required defaultValue="">
                <option value="" disabled>Select…</option>
                {documents.map((d) => <option key={d.id} value={d.id}>{d.documentNumber ? `${d.documentNumber} · ` : ""}{d.title}</option>)}
              </select>
            </label>
            <label>Relationship<input name="relationship_type" placeholder="e.g. Specification" /></label>
            <label className={c("span2")}>Notes<input name="notes" /></label>
            <div className={c("actions")}><button className={c("primary")} type="submit">Link document</button></div>
          </form>
        </div>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHead")}>
          <div>
            <h2>Scope summary</h2>
            <p>Schedule activities assigned to this location.</p>
          </div>
        </div>
        <div className={c("body")}>
          {tasks.length === 0 ? <div className="empty-card">No scope activities assigned here. Load the schedule in Data Bridge.</div> : (
            <div className="table-wrap"><table><thead><tr><th>Code</th><th>Activity</th><th>Status</th><th>Start</th><th>Finish</th></tr></thead><tbody>
              {tasks.map((t) => (
                <tr key={t.id}><td>{t.taskCode ?? "—"}</td><td>{t.name}</td><td>{t.status ?? "—"}</td><td>{t.startDate ?? "—"}</td><td>{t.finishDate ?? "—"}</td></tr>
              ))}
            </tbody></table></div>
          )}
        </div>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHead")}>
          <div>
            <h2>Budget summary</h2>
            <p>Room-level financial records already associated with this location.</p>
          </div>
          <span className="count-pill">{fmtMoney(budgets.reduce((s, b) => s + lineBudget(b), 0))}</span>
        </div>
        <div className={c("body")}>
          {budgets.length === 0 ? <div className="empty-card">No budget lines assigned here. Load the budget in Data Bridge.</div> : (
            <div className="table-wrap"><table><thead><tr><th>Line</th><th>Description</th><th>Bucket</th><th className="numeric">Amount</th></tr></thead><tbody>
              {budgets.map((b) => (
                <tr key={b.id}><td>{b.lineNo ?? "—"}</td><td>{b.description}</td><td>{b.budgetBucket ?? "—"}</td><td className="numeric">{fmtMoney(lineBudget(b))}</td></tr>
              ))}
            </tbody></table></div>
          )}
        </div>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHead")}>
          <div>
            <h2>Finish summary</h2>
            <p>Selections and finish items assigned to this location.</p>
          </div>
          <span className="count-pill">{finishes.filter((f) => isResolvedSelection(f.status)).length} / {finishes.length} resolved</span>
        </div>
        <div className={c("body")}>
          {finishes.length === 0 ? <div className="empty-card">No finish items assigned here. Load the finish schedule in Data Bridge.</div> : (
            <div className="table-wrap"><table><thead><tr><th>Category</th><th>Item</th><th>Status</th><th className="numeric">Allowance</th></tr></thead><tbody>
              {finishes.map((f) => (
                <tr key={f.id}>
                  <td>{f.category}</td><td>{f.itemName ?? f.product ?? "—"}</td>
                  <td>{f.status ?? "Not set"}{finishNeedsBudget(f) ? " · needs price" : ""}</td>
                  <td className="numeric">{fmtMoney(f.budgetAllowance == null ? null : Number(f.budgetAllowance))}</td>
                </tr>
              ))}
            </tbody></table></div>
          )}
        </div>
      </section>
    </>
  );
}
