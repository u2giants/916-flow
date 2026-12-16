import Link from "next/link";
import { requireProject } from "@/lib/project";
import { getDb, schema } from "@/lib/db/client";
import { listChoices, listRooms } from "@/lib/queries/design2";
import { EmptyCard, Metric, PageHead, money } from "@/components/design2/ui";
import { eq } from "drizzle-orm";

export default async function DesignSetupPage() {
  const project = await requireProject();
  const db = await getDb();
  const [rooms, choices, budgetLines] = await Promise.all([
    listRooms(project.id),
    listChoices(project.id),
    db.select().from(schema.budgetLines).where(eq(schema.budgetLines.projectId, project.id)),
  ]);
  const budgetTotal = budgetLines.reduce((s, b) => s + Number(b.originalBudget ?? 0), 0);
  const knownChoiceTotal = choices.reduce((s, c) => s + (c.budgetAmount === null ? 0 : Number(c.budgetAmount)), 0);
  const unknown = choices.filter((c) => c.budgetAmount === null).length;

  return (
    <>
      <PageHead eyebrow="Design Setup" title="Setup for the design room list and choice budgets"
        actions={<>
          <Link className="small-button" href="/design/setup/rooms">Room audit</Link>
          <Link className="small-button" href="/design/setup/choices">Choice budgets</Link>
          <Link className="small-button" href="/design/setup/acceptance">Acceptance</Link>
        </>}>
        Set up rooms and the choice budgets that feed the design pages. Blank budgets mean not set yet; they are never treated as $0.
      </PageHead>

      <section className="metric-grid">
        <Metric label="Active rooms" value={rooms.length} />
        <Metric label="Choices" value={choices.length} note={`${unknown} with unknown budget`} />
        <Metric label="Known choice budgets" value={money(knownChoiceTotal)} />
        <Metric label="Budget lines (Budget)" value={money(budgetTotal)} note="From Data Bridge budget import" />
      </section>

      {rooms.length === 0 ? (
        <EmptyCard title="No rooms yet." href="/data" label="Open Data Bridge">Load the room list first so choices and boards can point at rooms.</EmptyCard>
      ) : null}
    </>
  );
}
