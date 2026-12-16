import Link from "next/link";
import { requireProject } from "@/lib/project";
import { getDb, schema } from "@/lib/db/client";
import { listChoices, listRooms } from "@/lib/queries/design2";
import { EmptyCard, PageHead, Metric } from "@/components/design2/ui";
import { eq } from "drizzle-orm";

export default async function RoomAuditPage() {
  const project = await requireProject();
  const db = await getDb();
  const [rooms, boards, choices] = await Promise.all([
    listRooms(project.id),
    db.select().from(schema.design2IdeaBoards).where(eq(schema.design2IdeaBoards.projectId, project.id)),
    listChoices(project.id),
  ]);
  const rows = rooms.map((r) => ({
    room: r,
    boards: boards.filter((b) => b.roomId === r.id).length,
    choices: choices.filter((c) => c.roomId === r.id).length,
  }));
  const missingBoard = rows.filter((r) => r.boards === 0).length;

  return (
    <>
      <PageHead eyebrow="Design Setup · Room audit" title="Room audit"
        actions={<Link className="small-button" href="/design/setup">Setup</Link>}>
        Every active room should have one inspiration board and its selections. Rooms are maintained in the Rooms import.
      </PageHead>

      <section className="metric-grid">
        <Metric label="Active rooms" value={rooms.length} />
        <Metric label="Without a board" value={missingBoard} />
      </section>

      {rows.length === 0 ? (
        <EmptyCard title="No rooms yet." href="/data" label="Open Data Bridge">Import the room list to start the audit.</EmptyCard>
      ) : (
        <section className="panel">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Code</th><th>Room</th><th>Level</th><th>Area (sq ft)</th><th>Boards</th><th>Choices</th></tr></thead>
              <tbody>
                {rows.map(({ room, boards: b, choices: c }) => (
                  <tr key={room.id}>
                    <td>{room.code ?? "—"}</td>
                    <td>{room.name}</td>
                    <td>{room.level ?? "—"}</td>
                    <td>{room.areaSqft ?? "Unknown"}</td>
                    <td>{b === 0 ? "Missing" : b}</td>
                    <td>{c}</td>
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
