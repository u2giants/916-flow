import { requireProject } from "@/lib/project";
import { money, selectedProducts } from "@/lib/queries/design";

/** Print-friendly tear sheets. Use the browser's Print > Save as PDF. */
export default async function TearSheetsPage() {
  const project = await requireProject();
  const selected = await selectedProducts(project.id);
  const generated = new Date().toLocaleString("en-US", { timeZone: "America/New_York" });

  return (
    <div>
      <style>{`@media print { .tear-sheet { page-break-after: always; } .no-print { display: none; } }`}</style>
      <p className="no-print muted">Print this page, or use Save as PDF in your browser. Generated {generated} (New York time).</p>
      {selected.length === 0 ? (
        <div className="empty-card"><strong>No selected products yet.</strong><p className="muted">Select a product on a choice to create its tear sheet.</p></div>
      ) : selected.map((c) => {
        const o = c.selected!;
        return (
          <article key={c.item.id} className="tear-sheet panel">
            <p className="eyebrow">{c.room ? `${c.room.code ? c.room.code + " · " : ""}${c.room.name}` : "Project-wide"} · {c.item.category}</p>
            <h2>{o.name}</h2>
            <p className="muted">Choice: {c.item.itemName ?? c.item.product ?? "Choice"}</p>
            {o.photoPath ? <img src={o.photoPath} alt={o.photoAlt ?? o.name} style={{ maxWidth: 320, maxHeight: 320 }} /> : <div style={{ width: 320, height: 200, background: "var(--color-surface-muted, #eee)" }} />}
            <table>
              <tbody>
                <tr><th>Brand</th><td>{o.brand ?? "-"}</td></tr>
                <tr><th>Model / SKU</th><td>{[o.model, o.sku].filter(Boolean).join(" · ") || "-"}</td></tr>
                <tr><th>Finish / color</th><td>{[o.finish, o.color].filter(Boolean).join(" · ") || "-"}</td></tr>
                <tr><th>Vendor</th><td>{o.vendorName ?? "-"}</td></tr>
                <tr><th>Quantity</th><td>{o.quantity ? `${Number(o.quantity)} ${o.unit ?? ""}` : "-"}</td></tr>
                <tr><th>Price</th><td>{c.cost == null ? (o.priceType === "quote" ? "Quote" : "Not priced") : money(c.cost)}</td></tr>
                <tr><th>Product link</th><td>{o.productUrl ?? "-"}</td></tr>
                <tr><th>Notes</th><td>{o.notes ?? "-"}</td></tr>
                <tr><th>IDs</th><td>Choice {c.item.id} · Product {o.id}</td></tr>
              </tbody>
            </table>
          </article>
        );
      })}
    </div>
  );
}
