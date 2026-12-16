import Link from "next/link";
import { requireProject } from "@/lib/project";
import { listArchitectureAssets } from "@/lib/queries/design2";
import { addArchitectureAsset } from "@/lib/queries/design2-actions";
import { EmptyCard, PageHead } from "@/components/design2/ui";

const KINDS = [["render", "Rendering"], ["pdf", "PDF / drawing"], ["model", "3D model"], ["image", "Image"], ["other", "Other"]];
const KIND_LABEL = Object.fromEntries(KINDS);
const IMAGE_EXT = /\.(png|jpe?g|webp|gif)$/i;

export default async function ArchitecturePage() {
  const project = await requireProject();
  const assets = await listArchitectureAssets(project.id);

  return (
    <>
      <PageHead eyebrow="Architecture" title="Architecture assets"
        actions={<Link className="small-button" href="/design">Back to design</Link>}>
        Renders, drawings, PDFs and 3D model files for this house. Upload files here; they are stored with this house only.
      </PageHead>

      <section className="panel">
        <h2>Upload an asset</h2>
        <form action={addArchitectureAsset} className="wizardGrid" encType="multipart/form-data">
          <label>Title<input name="title" placeholder="Front elevation review" /></label>
          <label>Type
            <select name="kind" defaultValue="render">
              {KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label>File<input name="file" type="file" required accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.glb,.gltf" /></label>
          <div><button className="primary-button" type="submit">Upload</button></div>
        </form>
      </section>

      {assets.length === 0 ? (
        <EmptyCard title="No architecture files yet.">Upload a rendering, drawing, PDF or 3D model above.</EmptyCard>
      ) : (
        <section className="panel">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Asset</th><th>Type</th><th>File</th><th>Size</th></tr></thead>
              <tbody>
                {assets.map((a) => (
                  <tr key={a.id}>
                    <td><strong>{a.title}</strong>
                      {IMAGE_EXT.test(a.filePath) ? <div><img src={a.filePath} alt={a.title} style={{ maxWidth: 240, borderRadius: 6 }} /></div> : null}
                    </td>
                    <td>{KIND_LABEL[a.kind] ?? a.kind}</td>
                    <td><a href={a.filePath} download={a.fileName}>Download {a.fileName}</a></td>
                    <td>{Math.max(1, Math.round(a.sizeBytes / 1024))} KB</td>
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
