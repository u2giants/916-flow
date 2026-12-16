import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProject } from "@/lib/project";
import { fmtMoney, fmtNum, finishNeedsBudget, getRoomDetail, isResolvedSelection, lineBudget } from "@/lib/queries/explore";

const c = (n: string) => `room-module__RJkZBG__${n}`;

export default async function RoomDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const project = await requireProject();
  const { id } = await params;
  const d = await getRoomDetail(project.id, id);
  if (!d) notFound();
  const { room, finishItems, budgetLines, scheduleTasks, procurementItems, planLinks, docLinks, chosen, knownBudget, needBudget, complete, openBlockers } = d;
  const total = finishItems.length;

  return (
    <>
      <div className={c("breadcrumbs")}>
        <Link href="/design/rooms">Rooms</Link> <span>/</span> <span>{room.level ?? "No level"} · {room.code ?? "—"}</span>
      </div>

      <section className={c("hero")}>
        <div className={c("heroCopy")}>
          <p className={c("heroKicker")}>{room.code ?? "—"} · {room.level ?? "No level"}</p>
          <h1>{room.name}</h1>
          <p className="muted">{room.areaSqft ? `${fmtNum(Number(room.areaSqft))} sq ft` : "Area not recorded"} · Design package {complete}% complete</p>
        </div>
        <div className={c("heroActions")}>
          <Link className="small-button" href={`/locations/${room.id}`}>Edit location</Link>
          <Link className="small-button" href={`/design/room/${room.id}/handoff`}>Review handoff</Link>
        </div>
      </section>

      <section className={c("summaryStrip")}>
        <article className={c("summaryCard")}><span>Resolved</span><strong>{chosen} / {total}</strong></article>
        <article className={c("summaryCard")}><span>Known budget</span><strong>{fmtMoney(knownBudget)}</strong></article>
        <article className={c("summaryCard")}><span>Need budget</span><strong>{needBudget}</strong></article>
        <article className={c("summaryCard")}><span>Sign-off blockers</span><strong>{openBlockers.length}</strong></article>
      </section>

      <section className={c("section")}>
        <div className={c("sectionHead")}>
          <div>
            <h2>Finish items</h2>
            <p>Every finish and selection recorded for this room.</p>
          </div>
          <span className={c("count")}>{total}</span>
        </div>
        {total === 0 ? (
          <div className={c("empty")}>No finish items for this room yet. Load the finish schedule in <Link href="/data">Data Bridge</Link>.</div>
        ) : (
          <div className={c("choiceGrid")}>
            {finishItems.map((f) => (
              <article className={c("choiceCard")} key={f.id}>
                <div className={c("choiceTop")}>
                  <div className={c("choiceIcon")}>{f.category.slice(0, 1).toUpperCase()}</div>
                  <span className={c("choiceStatus")}>{isResolvedSelection(f.status) ? "Resolved" : "Still to choose"}</span>
                </div>
                <h3>{f.itemName ?? f.product ?? "Untitled item"}</h3>
                <p className={c("choiceMeta")}>{f.category}{f.manufacturer ? ` · ${f.manufacturer}` : ""}{f.product ? ` · ${f.product}` : ""}</p>
                <dl>
                  <dt>Allowance</dt><dd>{fmtMoney(f.budgetAllowance == null ? null : Number(f.budgetAllowance))}</dd>
                  <dt>Pricing</dt><dd>{f.pricingStatus ?? "Not set"}{finishNeedsBudget(f) ? " · needs price" : ""}</dd>
                  <dt>Quantity</dt><dd>{fmtNum(f.baseQuantity == null ? null : Number(f.baseQuantity))} {f.unit ?? ""}</dd>
                </dl>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className={c("secondaryGrid")}>
        <div className={c("section")}>
          <div className={c("panelHead")}><h2>Budget lines</h2><span className={c("count")}>{budgetLines.length}</span></div>
          {budgetLines.length === 0 ? <div className={c("empty")}>No budget lines for this room.</div> : (
            <div className="table-wrap"><table><thead><tr><th>Line</th><th>Description</th><th className="numeric">Amount</th></tr></thead><tbody>
              {budgetLines.map((b) => <tr key={b.id}><td>{b.lineNo ?? "—"}</td><td>{b.description}</td><td className="numeric">{fmtMoney(lineBudget(b))}</td></tr>)}
            </tbody></table></div>
          )}
        </div>
        <div className={c("section")}>
          <div className={c("panelHead")}><h2>Procurement</h2><span className={c("count")}>{procurementItems.length}</span></div>
          {procurementItems.length === 0 ? <div className={c("empty")}>No procurement items for this room.</div> : (
            <div className="table-wrap"><table><thead><tr><th>Item</th><th>Status</th><th>Delivery</th></tr></thead><tbody>
              {procurementItems.map((p) => <tr key={p.id}><td>{p.itemName}</td><td>{p.status ?? "—"}{p.installReady ? " · install ready" : ""}</td><td>{p.expectedDeliveryDate ?? "—"}</td></tr>)}
            </tbody></table></div>
          )}
        </div>
        <div className={c("section")}>
          <div className={c("panelHead")}><h2>Schedule</h2><span className={c("count")}>{scheduleTasks.length}</span></div>
          {scheduleTasks.length === 0 ? <div className={c("empty")}>No schedule tasks for this room.</div> : (
            <div className="table-wrap"><table><thead><tr><th>Task</th><th>Status</th><th>Start</th><th>Finish</th></tr></thead><tbody>
              {scheduleTasks.map((t) => <tr key={t.id}><td>{t.name}</td><td>{t.status ?? "—"}</td><td>{t.startDate ?? "—"}</td><td>{t.finishDate ?? "—"}</td></tr>)}
            </tbody></table></div>
          )}
        </div>
        <div className={c("section")}>
          <div className={c("panelHead")}><h2>Plans &amp; documents</h2><span className={c("count")}>{planLinks.length + docLinks.length}</span></div>
          {planLinks.length + docLinks.length === 0 ? <div className={c("empty")}>No plans or documents linked to this room.</div> : (
            <ul className={c("simpleList")}>
              {planLinks.map((l) => <li key={l.id}><Link href={`/drawings/${l.sheetId}`}>{l.sheet?.sheetNumber} · {l.sheet?.title}</Link></li>)}
              {docLinks.map((l) => <li key={l.id}><Link href={`/documents/${l.documentId}`}>{l.document?.title}</Link></li>)}
            </ul>
          )}
        </div>
      </section>
    </>
  );
}
