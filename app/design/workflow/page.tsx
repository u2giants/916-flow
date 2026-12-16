import Link from "next/link";
import { requireProject } from "@/lib/project";
import { listChoices, listReviews } from "@/lib/queries/design2";
import { setReviewState } from "@/lib/queries/design2-actions";
import { EmptyCard, PageHead, Metric } from "@/components/design2/ui";

const REVIEW_STATES = [
  ["pending", "Pending"], ["approved", "Approved"], ["changes_requested", "Changes requested"], ["declined", "Declined"], ["cancelled", "Cancelled"],
];
const LABEL = Object.fromEntries(REVIEW_STATES);

export default async function WorkflowPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const [reviews, choices] = await Promise.all([listReviews(project.id), listChoices(project.id)]);
  const state = sp.state ?? "all";
  const shown = reviews.filter((r) => state === "all" || r.state === state);

  return (
    <>
      <PageHead eyebrow="Project + Client" title={project.name}
        actions={<Link className="primary-button" href="/design/workflow/new">Request review</Link>}>
        Selections, review decisions, files and discussion in one project context.
      </PageHead>

      <section className="metric-grid">
        <Metric label="Selections" value={choices.length} />
        <Metric label="Pending review" value={reviews.filter((r) => r.state === "pending").length} />
        <Metric label="Approved" value={reviews.filter((r) => r.state === "approved").length} />
      </section>

      <section className="panel">
        <h2>Review inbox</h2>
        <form className="wizardGrid" method="get">
          <label>Status
            <select name="state" defaultValue={state}>
              <option value="all">All</option>
              {REVIEW_STATES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <div><button className="small-button" type="submit">Filter</button></div>
        </form>
        <p className="muted">Approvals apply to the captured selection details. They do not order products or authorize payments.</p>
        {shown.length === 0 ? (
          <EmptyCard title="No reviews match this view.">Start from a selection below.</EmptyCard>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Selection</th><th>Notes</th><th>Status</th><th>Change status</th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td>{r.choice?.name ?? "Removed selection"}</td>
                    <td>{r.notes ?? ""}</td>
                    <td>{LABEL[r.state] ?? r.state}</td>
                    <td>
                      <form action={setReviewState}>
                        <input type="hidden" name="review_id" value={r.id} />
                        <select name="state" defaultValue={r.state}>
                          {REVIEW_STATES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>{" "}
                        <button className="small-button" type="submit">Save</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>Project selections</h2>
        <p className="muted">Open a choice to compare products or attach documents. Request review when the proposed product is ready.</p>
        {choices.length === 0 ? (
          <EmptyCard title="No selections yet." href="/design/setup/choices" label="Add a choice">Create a choice to start the review flow.</EmptyCard>
        ) : (
          <div className="workflow-module__NfkBXa__cards">
            {choices.map((c) => (
              <article key={c.id} className="workflow-module__NfkBXa__card">
                <span className="workflow-module__NfkBXa__badge">{c.status}</span>
                <h3>{c.name}</h3>
                <p className="muted">{c.room ? `${c.room.code ? c.room.code + " · " : ""}${c.room.name}` : "Whole house / room TBD"}</p>
                <div className="workflow-module__NfkBXa__links">
                  <Link href={`/design/workflow/new?choice=${c.id}`}>Request review</Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
