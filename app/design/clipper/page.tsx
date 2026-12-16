import Link from "next/link";
import { PageHead } from "@/components/design2/ui";

export default function ClipperPage() {
  return (
    <>
      <PageHead eyebrow="Product Clipper" title="Collect inspiration as you browse"
        actions={<><Link className="small-button" href="/design/inbox">← Design Inbox</Link><Link className="small-button" href="/design/ideas">Ideas &amp; mood boards</Link></>}>
        Choose a product image and details on a vendor website, then assign the draft to a project and room here.
      </PageHead>
      <section className="panel">
        <details open>
          <summary>Get the browser Clipper</summary>
          <p>Download the browser Clipper for Chrome or Edge.</p>
          <button className="small-button" type="button" disabled>Download (coming soon)</button>
          <p className="muted">The Clipper download is not available yet. Until then, paste product page links into the Design Inbox.</p>
          <p className="muted">Selected page text can become the description. Check the price before saving.</p>
        </details>
      </section>
    </>
  );
}
