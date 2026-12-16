import Link from "next/link";
import { requireProject } from "@/lib/project";
import { listChoices } from "@/lib/queries/design2";
import { requestReview } from "@/lib/queries/design2-actions";
import { PageHead } from "@/components/design2/ui";

export default async function NewReviewPage({ searchParams }: { searchParams: Promise<{ choice?: string }> }) {
  const sp = await searchParams;
  const project = await requireProject();
  const choices = await listChoices(project.id);
  const preset = choices.find((c) => c.id === sp.choice);

  return (
    <>
      <PageHead eyebrow="Project + Client" title={project.name}
        actions={<Link className="small-button" href="/design/workflow">Back to workflow</Link>}>
        Send a selection to the client for review. Approvals apply to the captured details only.
      </PageHead>
      <section className="panel">
        <h2>Request review</h2>
        {choices.length === 0 ? (
          <p className="muted">No selections yet. <Link href="/design/setup/choices">Add a choice</Link> first.</p>
        ) : (
          <form action={requestReview} className="wizardGrid">
            <label>Selection
              <select name="choice_id" defaultValue={preset?.id ?? ""} required>
                <option value="" disabled>Choose a selection</option>
                {choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label>Notes for the reviewer<textarea name="notes" placeholder="What should the reviewer look at?" /></label>
            <div><button className="primary-button" type="submit">Request review</button></div>
          </form>
        )}
      </section>
    </>
  );
}
