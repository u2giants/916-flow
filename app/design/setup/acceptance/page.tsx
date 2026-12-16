import Link from "next/link";
import { requireProject } from "@/lib/project";
import { acceptanceChecks } from "@/lib/queries/design2";
import { PageHead } from "@/components/design2/ui";

const ROUTES = [
  ["/design", "01 Home", "Glanceable plan, progress, attention, rooms, recent choices and ideas."],
  ["/design/setup/rooms", "02 Rooms", "Every room opens cleanly and reflects the room checklist."],
  ["/design/budget", "03 Budget", "Planned, Expected and Chosen stay truthful; unknown money never becomes $0."],
  ["/design/choices", "04 Choices", "Search and filter states, and every active choice opens its details."],
  ["/design/ideas", "05 Ideas", "Every room has one inspiration board with truthful link behavior."],
];

export default async function AcceptancePage() {
  const project = await requireProject();
  const checks = await acceptanceChecks(project.id);
  const open = checks.filter((c) => !c.ok).length;

  return (
    <>
      <PageHead eyebrow="Design Setup · Acceptance" title="Design release acceptance"
        actions={<><Link className="small-button" href="/design/setup">Source setup</Link><Link className="small-button" href="/design/setup/rooms">Room audit</Link></>}>
        Checks that the data is true before visual sign-off. Each check counts real records in this house.
      </PageHead>

      <section className="panel">
        <h2>Integrity gate</h2>
        <p className="muted">{open === 0 ? "All checks pass." : `${open} check${open === 1 ? "" : "s"} need attention.`}</p>
        <ul>
          {checks.map((c) => (
            <li key={c.label}>
              <strong>{c.ok ? "Pass" : "Needs attention"}</strong> — {c.label}
              {c.count ? ` (${c.count})` : ""}
              {c.note ? <div className="muted">{c.note}</div> : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2>Wife-facing route review</h2>
        <p className="muted">Visual QA is performed against these primary destinations on desktop and mobile.</p>
        <ul>
          {ROUTES.map(([href, title, note]) => (
            <li key={href}><Link href={href}>{title}</Link> — {note}</li>
          ))}
        </ul>
      </section>
    </>
  );
}
