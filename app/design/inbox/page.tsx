import Link from "next/link";
import { requireProject } from "@/lib/project";
import { listInbox, listRooms, roomLabel, listChoices } from "@/lib/queries/design2";
import { addInboxCapture, captureToInbox, setInboxState } from "@/lib/queries/design2-actions";
import { EmptyCard, PageHead, money } from "@/components/design2/ui";

const KINDS = ["Product", "Material / finish", "Fixture", "Furniture", "Lighting", "Plumbing", "Millwork", "Appliance", "Decor", "Other"];

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ q?: string; state?: string; room?: string }> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const [captures, rooms, choices] = await Promise.all([listInbox(project.id, sp), listRooms(project.id), listChoices(project.id)]);

  return (
    <>
      <PageHead eyebrow="Design Inbox" title="Capture first. Decide where it belongs later."
        actions={<><Link className="small-button" href="/design/inbox/import">Import from Pinterest / Instagram</Link><Link className="small-button" href="/design/ideas">Room inspiration boards</Link></>}>
        Paste a product link or save a photo or manual item. Everything lands here as reviewable draft data until you explicitly create a product choice.
      </PageHead>

      <section className="panel">
        <h2>Paste a product page.</h2>
        <p className="muted">We store the address as a draft. Details such as price and photo are not fetched automatically; add them by hand below.</p>
        <form action={captureToInbox} className="wizardGrid">
          <label>Product page URL<input name="product_url" type="url" placeholder="https://vendor.com/product…" required /></label>
          <div><button className="primary-button" type="submit">Capture to Inbox</button></div>
        </form>
        <p className="muted">Get the browser Clipper: <Link href="/design/clipper">Clipper</Link></p>
      </section>

      <section className="panel">
        <h2>Save a photo or manual item.</h2>
        <details>
          <summary>+ Add photo / manual capture</summary>
          <form action={addInboxCapture} className="wizardGrid">
            <label>Title<input name="title" placeholder="Powder room faucet, kitchen stone sample…" required /></label>
            <label>Type
              <select name="candidate_kind" defaultValue="Product">
                {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </label>
            <label>Room (optional)
              <select name="room_id" defaultValue="">
                <option value="">Leave unclassified</option>
                {rooms.map((r) => <option key={r.id} value={r.id}>{roomLabel(r)}</option>)}
              </select>
            </label>
            <label>Choice (optional)
              <select name="choice_group_id" defaultValue="">
                <option value="">No choice yet</option>
                {choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label>Brand<input name="brand" /></label>
            <label>Model<input name="model" /></label>
            <label>SKU<input name="sku" /></label>
            <label>Vendor / store<input name="vendor_name" /></label>
            <label>Price<input name="price_amount" type="number" step="0.01" min="0" /></label>
            <label>Currency<input name="currency" defaultValue="USD" /></label>
            <label>Product link<input name="product_url" type="url" placeholder="https://…" /></label>
            <label>Photo<input name="image" type="file" accept="image/*" /></label>
            <label>Description<textarea name="description" /></label>
            <label>Notes<textarea name="notes" placeholder="Why it is interesting, size/finish notes, showroom details…" /></label>
            <div><button className="primary-button" type="submit">Save to Inbox</button></div>
          </form>
        </details>
      </section>

      <section className="panel">
        <h2>{captures.length} captures</h2>
        <form className="wizardGrid" method="get">
          <label>Search<input name="q" defaultValue={sp.q ?? ""} placeholder="Brand, room, product…" /></label>
          <label>State
            <select name="state" defaultValue={sp.state ?? "open"}>
              <option value="open">Open</option>
              <option value="inbox">Inbox only</option>
              <option value="reviewing">Reviewing</option>
              <option value="promoted">Promoted</option>
              <option value="discarded">Discarded</option>
              <option value="all">All</option>
            </select>
          </label>
          <label>Room
            <select name="room" defaultValue={sp.room ?? "all"}>
              <option value="all">All rooms</option>
              <option value="unclassified">Unclassified</option>
              {rooms.map((r) => <option key={r.id} value={r.id}>{roomLabel(r)}</option>)}
            </select>
          </label>
          <div><button className="small-button" type="submit">Show</button></div>
        </form>
      </section>

      {captures.length === 0 ? (
        <EmptyCard title="Nothing in the inbox yet.">Capture a product page or add a photo above.</EmptyCard>
      ) : (
        <section className="panel">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Capture</th><th>Room</th><th>Price</th><th>Source</th><th>State</th><th>Move to</th></tr></thead>
              <tbody>
                {captures.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.title}</strong>
                      <div className="muted">{[c.brand, c.model, c.sku].filter(Boolean).join(" · ")}</div>
                      {c.productUrl ? <a href={c.productUrl} target="_blank" rel="noreferrer">Product link</a> : null}
                      {c.imagePath ? <div><img src={c.imagePath} alt={c.title} style={{ maxWidth: 120, borderRadius: 6 }} /></div> : null}
                    </td>
                    <td>{c.room ? roomLabel(c.room) : "Unclassified"}</td>
                    <td>{money(c.priceAmount, c.currency ?? "USD")}</td>
                    <td>{c.platform ?? c.source}</td>
                    <td>{c.state}</td>
                    <td>
                      <form action={setInboxState}>
                        <input type="hidden" name="capture_id" value={c.id} />
                        <select name="state" defaultValue={c.state}>
                          <option value="open">Open</option>
                          <option value="reviewing">Reviewing</option>
                          <option value="promoted">Promoted</option>
                          <option value="discarded">Discarded</option>
                        </select>{" "}
                        <button className="small-button" type="submit">Save</button>
                      </form>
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
