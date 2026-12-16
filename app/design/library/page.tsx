import Link from "next/link";
import { requireProject } from "@/lib/project";
import { listLibrary, listRooms, roomLabel } from "@/lib/queries/design2";
import { addLibraryItem, copyLibraryToChoice, toggleLibraryFlag } from "@/lib/queries/design2-actions";
import { EmptyCard, PageHead, money } from "@/components/design2/ui";

const KINDS = ["Product", "Material / finish", "Fixture", "Furniture", "Lighting", "Plumbing", "Millwork", "Appliance", "Decor", "Other"];

type Sp = { q?: string; state?: string; kind?: string; vendor?: string; brand?: string; sort?: string; view?: string; favorites?: string };

export default async function LibraryPage({ searchParams }: { searchParams: Promise<Sp> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const [items, all, rooms] = await Promise.all([
    listLibrary(project.id, { ...sp, favorites: sp.favorites === "on" }),
    listLibrary(project.id, { state: "all" }),
    listRooms(project.id),
  ]);
  const vendors = [...new Set(all.map((i) => i.vendorName).filter((x): x is string => !!x))].sort();
  const brands = [...new Set(all.map((i) => i.brand).filter((x): x is string => !!x))].sort();
  const gallery = sp.view !== "compact";

  return (
    <>
      <PageHead eyebrow="Design Library" title="Your product library."
        actions={<><Link className="small-button" href="/design/inbox">Design Inbox</Link><Link className="small-button" href="/design/setup/choices">Project choices</Link></>}>
        Collect products and finishes, save your favorites, and copy items into project choices when you are ready.
      </PageHead>

      <section className="panel">
        <details>
          <summary>+ Add reusable item</summary>
          <p className="muted">This creates no project product and changes no choice. Use “Copy to project choice” when you are ready to review it for a room.</p>
          <form action={addLibraryItem} className="wizardGrid">
            <label>Name<input name="name" placeholder="Kitchen faucet, white oak flooring, pendant…" required /></label>
            <label>Type
              <select name="item_kind" defaultValue="Product">
                {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </label>
            <label>Brand<input name="brand" /></label>
            <label>Model<input name="model" /></label>
            <label>SKU<input name="sku" /></label>
            <label>Finish<input name="finish" /></label>
            <label>Color<input name="color" /></label>
            <label>Vendor / store<input name="vendor_name" /></label>
            <label>Unit<input name="unit" placeholder="ea, sf, lf…" /></label>
            <label>Price<input name="price_amount" type="number" step="0.01" min="0" /></label>
            <label>Currency<input name="currency" defaultValue="USD" /></label>
            <label>Product link<input name="product_url" type="url" placeholder="https://…" /></label>
            <label>Image URL<input name="image_url" type="url" placeholder="https://…" /></label>
            <label>Description<textarea name="description" /></label>
            <label>Notes<textarea name="notes" placeholder="Reusable specification, preferred finish, showroom notes…" /></label>
            <div><button className="primary-button" type="submit">Create library item</button></div>
          </form>
        </details>
      </section>

      <section className="panel">
        <h2>{items.length} items</h2>
        <form className="wizardGrid" method="get">
          <label>Search<input name="q" defaultValue={sp.q ?? ""} placeholder="Brand, model, finish…" /></label>
          <label>State
            <select name="state" defaultValue={sp.state ?? "active"}>
              <option value="active">Active</option><option value="archived">Archived</option><option value="all">All</option>
            </select>
          </label>
          <label>Category
            <select name="kind" defaultValue={sp.kind ?? "all"}>
              <option value="all">All categories</option>
              {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </label>
          <label>Vendor
            <select name="vendor" defaultValue={sp.vendor ?? "all"}>
              <option value="all">All vendors</option>
              {vendors.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
          <label>Brand
            <select name="brand" defaultValue={sp.brand ?? "all"}>
              <option value="all">All brands</option>
              {brands.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </label>
          <label>Sort
            <select name="sort" defaultValue={sp.sort ?? "recent"}>
              <option value="recent">Recently updated</option><option value="name">Name</option><option value="price">Price</option>
            </select>
          </label>
          <label>View
            <select name="view" defaultValue={sp.view ?? "gallery"}>
              <option value="gallery">Gallery</option><option value="compact">Compact</option>
            </select>
          </label>
          <label><input type="checkbox" name="favorites" defaultChecked={sp.favorites === "on"} /> Favorites only</label>
          <div><button className="small-button" type="submit">Show</button> <Link href="/design/library">Clear filters</Link></div>
        </form>
      </section>

      {items.length === 0 ? (
        <EmptyCard title="Your library is empty.">Add a reusable product or finish above.</EmptyCard>
      ) : (
        <section className="panel">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Item</th><th>Category</th><th>Vendor</th><th>Price</th><th>Actions</th></tr></thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id}>
                    <td><strong>{i.name}</strong>{gallery && i.imageUrl ? <div><img src={i.imageUrl} alt={i.name} style={{ maxWidth: 140, borderRadius: 6 }} /></div> : null}
                      <div className="muted">{[i.brand, i.model, i.sku, i.finish, i.color].filter(Boolean).join(" · ")}</div></td>
                    <td>{i.itemKind}</td>
                    <td>{i.vendorName ?? "Unknown"}</td>
                    <td>{money(i.priceAmount, i.currency ?? "USD")}{i.unit ? ` / ${i.unit}` : ""}</td>
                    <td>
                      <form action={toggleLibraryFlag} style={{ display: "inline" }}>
                        <input type="hidden" name="item_id" value={i.id} />
                        <input type="hidden" name="field" value="favorite" />
                        <button className="small-button" type="submit">{i.favorite ? "Unfavorite" : "Favorite"}</button>
                      </form>{" "}
                      <form action={toggleLibraryFlag} style={{ display: "inline" }}>
                        <input type="hidden" name="item_id" value={i.id} />
                        <input type="hidden" name="field" value="archived" />
                        <button className="small-button" type="submit">{i.archived ? "Restore" : "Archive"}</button>
                      </form>
                      {!i.archived ? (
                        <form action={copyLibraryToChoice} style={{ marginTop: 6 }}>
                          <input type="hidden" name="item_id" value={i.id} />
                          <select name="room_id" defaultValue="">
                            <option value="">Whole house / room TBD</option>
                            {rooms.map((r) => <option key={r.id} value={r.id}>{roomLabel(r)}</option>)}
                          </select>{" "}
                          <button className="small-button" type="submit">Copy to project choice</button>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
