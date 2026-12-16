import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProject } from "@/lib/project";
import { DECISION_STATES, PRICE_TYPES, decisionStateLabel, getChoice, getChoiceDecisions, getChoiceFiles, money, optionCost } from "@/lib/queries/design";
import { addChoiceFile, addOption, archiveOption, selectOption, setChoiceBudget } from "@/app/design/actions";
import { StatusChip, StatusForm, EmptyCard, cc } from "@/components/design/ui";

export default async function ChoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const project = await requireProject();
  const { id } = await params;
  const choice = await getChoice(project.id, id);
  if (!choice) notFound();
  const [files, decisions] = await Promise.all([
    getChoiceFiles(project.id, id), getChoiceDecisions(project.id, id),
  ]);
  const { item, room, options, selected } = choice;
  const roomLabel = room ? `${room.level ?? ""}${room.code ? " · " + room.code : ""}${room.name ? " · " + room.name : ""}` : "Project-wide";

  return (
    <>
      <header className="page-heading">
        <p className="eyebrow">{roomLabel}</p>
        <h1>{item.itemName ?? item.product ?? "Choice"}</h1>
        <p className="muted">One place to see the plan, the current selection details, and where this choice stands.</p>
        <div className="small-button-row">
          {room ? <Link className="small-button" href={`/finishes/${room.id}`}>Room finish matrix</Link> : null}
          <Link className="small-button" href="/design/choices">All choices</Link>
        </div>
      </header>

      <div className="metric-grid">
        <div className="metric-card"><span className="muted">Planned amount</span><strong>{item.budgetAllowance == null ? "Not set" : money(Number(item.budgetAllowance))}</strong></div>
        <div className="metric-card"><span className="muted">Selected price</span><strong>{choice.cost == null ? "Not priced" : money(choice.cost)}</strong></div>
        <div className="metric-card"><span className="muted">Status</span><StatusChip status={choice.homeStatus} /></div>
      </div>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}><div><h2>Planned amount</h2><p>Set what the owner plans to spend on this choice.</p></div></div>
        <form action={setChoiceBudget} className="panel form-grid">
          <input type="hidden" name="choiceId" value={id} />
          <label><span>Planned amount</span><input name="budgetAmount" type="number" step="0.01" min="0" placeholder="e.g. 8000" defaultValue={item.budgetAllowance ?? ""} /></label>
          <div><button className="primary-button" type="submit">Save</button></div>
        </form>
      </section>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}><div><h2>Where this choice stands</h2><p>Update the simple homeowner status. This does not order, deliver or pay for anything.</p></div></div>
        <StatusForm choiceId={id} current={choice.homeStatus} />
      </section>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}><div><h2>Products</h2><p>Add each product you are considering. Select one to make it the choice.</p></div></div>
        {options.length === 0 ? (
          <EmptyCard title="No products yet." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Product</th><th>Brand / model</th><th>Vendor</th><th>Price</th><th>Notes</th><th /></tr></thead>
              <tbody>
                {options.map((o) => {
                  const cost = optionCost(o);
                  return (
                    <tr key={o.id}>
                      <td>
                        {o.photoPath ? <img src={o.photoPath} alt={o.photoAlt ?? o.name} width={72} height={72} style={{ objectFit: "cover", marginRight: 8 }} /> : null}
                        <strong>{o.name}</strong>{o.isSelected ? <span className="badge"> Selected</span> : null}
                        {o.productUrl ? <div><a href={o.productUrl} target="_blank" rel="noreferrer">Product link</a></div> : null}
                      </td>
                      <td>{[o.brand, o.model, o.sku].filter(Boolean).join(" · ") || "-"}</td>
                      <td>{o.vendorName ?? "-"}</td>
                      <td>{cost == null ? (o.priceType === "quote" ? "Quote" : "-") : money(cost)}{o.quantity ? <div className="muted">{o.quantity} {o.unit ?? ""}</div> : null}</td>
                      <td>{o.notes ?? ""}</td>
                      <td>
                        <div className="small-button-row">
                          {!o.isSelected ? (
                            <form action={selectOption}>
                              <input type="hidden" name="choiceId" value={id} />
                              <input type="hidden" name="optionId" value={o.id} />
                              <button className="small-button" type="submit">Select this product</button>
                            </form>
                          ) : null}
                          <form action={archiveOption}>
                            <input type="hidden" name="choiceId" value={id} />
                            <input type="hidden" name="optionId" value={o.id} />
                            <button className="small-button" type="submit">Archive</button>
                          </form>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {selected ? <p className="muted">Current selection: {selected.name}</p> : null}

        <details className="panel" style={{ marginTop: 16 }}>
          <summary>+ Add a product</summary>
          <form action={addOption} className="form-grid">
            <input type="hidden" name="choiceId" value={id} />
            <label><span>Product name *</span><input name="name" required /></label>
            <label><span>Brand</span><input name="brand" /></label>
            <label><span>Model</span><input name="model" /></label>
            <label><span>SKU</span><input name="sku" /></label>
            <label><span>Vendor / store</span><input name="vendorName" /></label>
            <label><span>Finish</span><input name="finish" /></label>
            <label><span>Color</span><input name="color" /></label>
            <label><span>Product link</span><input name="productUrl" type="url" /></label>
            <label><span>Price</span><input name="priceAmount" type="number" step="0.01" min="0" /></label>
            <label>
              <span>Price type</span>
              <select name="priceType" defaultValue="total">
                {PRICE_TYPES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </label>
            <label><span>Quantity</span><input name="quantity" type="number" step="0.001" min="0" /></label>
            <label><span>Unit</span><input name="unit" placeholder="ea, sf, lf" /></label>
            <label><span>Photo</span><input name="image" type="file" accept="image/*" /></label>
            <label><span>Notes</span><textarea name="notes" rows={3} /></label>
            <div><button className="primary-button" type="submit">Save product</button></div>
          </form>
        </details>
      </section>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}><div><h2>Choice documents</h2><p>Upload specifications, quotes or approvals against this choice.</p></div></div>
        {files.length === 0 ? <EmptyCard title="No documents yet." /> : (
          <ul>
            {files.map((f) => <li key={f.id}><a href={f.storagePath} target="_blank" rel="noreferrer">{f.title}</a> <span className="muted">{f.fileName}</span></li>)}
          </ul>
        )}
        <form action={addChoiceFile} className="panel form-grid">
          <input type="hidden" name="choiceId" value={id} />
          <label><span>Title</span><input name="title" placeholder="Title / description" /></label>
          <label><span>File</span><input name="file" type="file" required /></label>
          <div><button className="small-button" type="submit">Upload file</button></div>
        </form>
      </section>

      <section className={cc("section")}>
        <div className={cc("sectionHeader")}><div><h2>Decisions for this choice</h2><p>Questions and answers tied directly to this choice.</p></div></div>
        {decisions.length === 0 ? <EmptyCard title="No decisions on this choice." /> : (
          <ul>
            {decisions.map((d) => <li key={d.id}><strong>{d.title}</strong> <span className="muted">{decisionStateLabel(d.state)}{d.answer ? ` · ${d.answer}` : ""}</span></li>)}
          </ul>
        )}
        <p className="muted">Decision states: {DECISION_STATES.map((s) => s.label).join(", ")}. Manage them on <Link href="/design/decisions">Decisions</Link>.</p>
      </section>
    </>
  );
}
