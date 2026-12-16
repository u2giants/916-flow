import Link from "next/link";
import { requireProject } from "@/lib/project";
import { listRooms, roomLabel } from "@/lib/queries/design2";
import { importInspiration } from "@/lib/queries/design2-actions";
import { PageHead } from "@/components/design2/ui";

export default async function InboxImportPage() {
  const project = await requireProject();
  const rooms = await listRooms(project.id);

  return (
    <>
      <PageHead eyebrow="Design Inbox · Import" title="Import saved inspiration"
        actions={<Link className="small-button" href="/design/inbox">Back to inbox</Link>}>
        Paste links you have saved on Pinterest, Instagram or anywhere else, one per line. Each becomes a draft in the inbox.
      </PageHead>
      <section className="panel">
        <form action={importInspiration} className="wizardGrid">
          <label>
            Links (one per line; optionally &quot;title | url&quot;)
            <textarea name="urls" rows={8} placeholder={"https://www.pinterest.com/pin/12345\nBrass sconce | https://www.instagram.com/p/abc\nhttps://example.com/product/tile"} required />
          </label>
          <label>Bucket to a room now (optional)
            <select name="room_id" defaultValue="">
              <option value="">Leave unsorted</option>
              {rooms.map((r) => <option key={r.id} value={r.id}>{roomLabel(r)}</option>)}
            </select>
          </label>
          <div><button className="primary-button" type="submit">Import to inbox</button></div>
        </form>
        <p className="muted">Imported links carry their address and platform. They do not pull the image, price or product details yet.</p>
      </section>
    </>
  );
}
