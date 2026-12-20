import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { calcInvoices, loadBase } from "@/lib/queries/money";
import { readRows } from "@/lib/import/engine";
import { runCostImport } from "@/lib/import/costs";
import { Notice } from "@/components/money/Fields";
import { fmt2, num } from "@/components/money/options";
import css from "./costs.module.css";

const CLASSES = ["Hard", "Soft"] as const;

async function importCosts(form: FormData) {
  "use server";
  const project = await requireProject();
  const file = form.get("file") as File | null;
  if (!file || file.size === 0) redirect("/costs?msg=Choose a file first.");
  const rows = await readRows(file.name, await file.arrayBuffer());
  const r = await runCostImport(project.id, file.name, rows);
  revalidatePath("/", "layout");
  const err = r.errors.length ? ` ${r.errors.length} problem(s): ${r.errors.slice(0, 3).join("; ")}` : "";
  redirect(`/costs?msg=${encodeURIComponent(`Imported ${r.inserted} records, ${r.skipped} already there.${err}`)}`);
}

/** Moves one invoice (with its payments) to another sub-category. */
async function moveInvoice(form: FormData) {
  "use server";
  const project = await requireProject();
  const db = await getDb();
  const id = String(form.get("invoiceId"));
  const lineId = String(form.get("budgetLineId"));
  await db.update(schema.invoices).set({ budgetLineId: lineId })
    .where(and(eq(schema.invoices.id, id), eq(schema.invoices.projectId, project.id)));
  revalidatePath("/costs");
}

/** Moves one contract to another sub-category. Its invoices and payments stay where they are. */
async function moveContract(form: FormData) {
  "use server";
  const project = await requireProject();
  const db = await getDb();
  const id = String(form.get("commitmentId"));
  const lineId = String(form.get("budgetLineId"));
  await db.update(schema.commitments).set({ budgetLineId: lineId })
    .where(and(eq(schema.commitments.id, id), eq(schema.commitments.projectId, project.id)));
  revalidatePath("/costs");
}

/** Renames a sub-category or moves it to another category / cost class. */
async function editLine(form: FormData) {
  "use server";
  const project = await requireProject();
  const db = await getDb();
  const id = String(form.get("lineId"));
  const costClass = String(form.get("costClass"));
  const category = String(form.get("category") ?? "").trim();
  const sub = String(form.get("sub") ?? "").trim();
  if (!category || !sub) return;
  await db.update(schema.budgetLines).set({ costClass, budgetBucket: category, description: sub })
    .where(and(eq(schema.budgetLines.id, id), eq(schema.budgetLines.projectId, project.id)));
  revalidatePath("/costs");
}

async function addLine(form: FormData) {
  "use server";
  const project = await requireProject();
  const db = await getDb();
  const category = String(form.get("category") ?? "").trim();
  const sub = String(form.get("sub") ?? "").trim() || category;
  if (!category) return;
  await db.insert(schema.budgetLines).values({ projectId: project.id, costClass: String(form.get("costClass")),
    budgetBucket: category, description: sub, pricingStatus: "Contract", responsibility: "Owner" });
  revalidatePath("/costs");
}

const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);
const contractAmount = (c: { originalAmount: string | null; approvedChangeAmount: string | null }) =>
  num(c.originalAmount) + num(c.approvedChangeAmount);
const d = (v: string | null) => v ?? "—";

export default async function CostsPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const project = await requireProject();
  const sp = await searchParams;
  const base = await loadBase(project.id);
  const invs = calcInvoices(base).filter((i) => i.status !== "Void");
  const lines = base.lines.filter((l) => l.active);
  const vendorName = (id: string | null) => base.vendors.find((v) => v.id === id)?.name ?? "—";
  const lineLabel = (l: (typeof lines)[number]) => `${l.costClass ?? "Soft"} › ${l.budgetBucket ?? "Other"} › ${l.description}`;
  const sortedLines = [...lines].sort((a, b) => lineLabel(a).localeCompare(lineLabel(b)));

  const lineStats = (lineId: string) => {
    const li = invs.filter((i) => i.budgetLineId === lineId);
    const contracts = base.commitments.filter((c) => c.budgetLineId === lineId && c.status !== "Cancelled");
    const contract = sum(contracts, contractAmount);
    return { invoices: li, contracts, contract, billed: sum(li, (i) => i.due), paid: sum(li, (i) => i.paid) };
  };
  type Stats = { contract: number; billed: number; paid: number };
  const add = (xs: Stats[]): Stats => ({ contract: sum(xs, (x) => x.contract), billed: sum(xs, (x) => x.billed), paid: sum(xs, (x) => x.paid) });

  const tree = CLASSES.map((cls) => {
    const inClass = lines.filter((l) => (l.costClass ?? "Soft") === cls);
    const cats = [...new Set(inClass.map((l) => l.budgetBucket ?? "Other"))].sort((a, b) =>
      a === "Other" ? 1 : b === "Other" ? -1 : a.localeCompare(b));
    const categories = cats.map((cat) => {
      const subs = inClass.filter((l) => (l.budgetBucket ?? "Other") === cat)
        .map((l) => ({ line: l, ...lineStats(l.id) })).sort((a, b) => b.paid - a.paid);
      return { name: cat, subs, ...add(subs) };
    }).sort((a, b) => b.paid - a.paid);
    return { cls, categories, ...add(categories) };
  });
  const all = add(tree);
  const unassigned = invs.filter((i) => !i.budgetLineId || !lines.some((l) => l.id === i.budgetLineId));
  const unpaid = invs.filter((i) => i.open > 0.005);

  const Money = ({ s }: { s: Stats }) => (
    <><td className={css.num}>{s.contract ? fmt2(s.contract) : "—"}</td><td className={css.num}>{fmt2(s.billed)}</td>
      <td className={css.num}>{fmt2(s.paid)}</td><td className={css.num}>{fmt2(s.billed - s.paid)}</td></>
  );

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">MONEY</p>
          <h1>Project costs</h1>
          <p className="muted">Everything spent on the house, split into hard and soft costs, then category and sub-category. Each invoice is shown with the payments matched to it.</p>
        </div>
      </section>
      <Notice msg={sp.msg} />

      <section className="metric-grid">
        <article className="metric-card"><span>Paid so far</span><strong>{fmt2(all.paid)}</strong><small>Hard {fmt2(tree[0].paid)} · Soft {fmt2(tree[1].paid)} · after refunds</small></article>
        <article className="metric-card"><span>Billed</span><strong>{fmt2(all.billed)}</strong><small>{invs.length} invoices and receipts</small></article>
        <article className="metric-card"><span>Billed, not paid</span><strong>{fmt2(all.billed - all.paid)}</strong><small>{unpaid.length} open invoices</small></article>
        <article className="metric-card"><span>Signed contracts</span><strong>{fmt2(all.contract)}</strong><small>Total fees agreed</small></article>
      </section>

      {tree.map((t) => (
        <section key={t.cls} className={css.section}>
          <h2>{t.cls} costs <span className={css.total}>paid {fmt2(t.paid)}</span></h2>
          {t.categories.length === 0 ? <p className="muted">None yet.</p> : (
            <table className={css.table}>
              <thead><tr><th>Category / sub-category</th><th className={css.num}>Contract</th><th className={css.num}>Billed</th><th className={css.num}>Paid</th><th className={css.num}>Open</th></tr></thead>
              <tbody>
                {t.categories.map((cat) => [
                  <tr key={cat.name} className={css.cat}><td>{cat.name}</td><Money s={cat} /></tr>,
                  ...cat.subs.map((s) => [
                    <tr key={s.line.id} className={css.sub}><td>{s.line.description}</td><Money s={s} /></tr>,
                    ...s.contracts.map((c) => (
                      <tr key={c.id} className={css.inv}>
                        <td>
                          <div><strong>{vendorName(c.vendorId)}</strong> · Contract {d(c.reference)} · {d(c.commitmentDate)}{c.description && c.description !== c.reference ? ` · ${c.description}` : ""}</div>
                          <form action={moveContract} className={css.move}>
                            <input type="hidden" name="commitmentId" value={c.id} />
                            <select name="budgetLineId" defaultValue={c.budgetLineId ?? ""} aria-label="Move contract to sub-category">
                              {sortedLines.map((l) => <option key={l.id} value={l.id}>{lineLabel(l)}</option>)}
                            </select>
                            <button type="submit">Move</button>
                          </form>
                        </td>
                        <td className={css.num}>{fmt2(contractAmount(c))}</td><td className={css.num}></td><td className={css.num}></td><td className={css.num}></td>
                      </tr>
                    )),
                    ...s.invoices.map((i) => {
                      const pays = base.pays.filter((p) => p.invoiceId === i.id && p.status !== "Void");
                      const receiptOnly = i.invoiceType === "Owner Direct";
                      const refund = i.due < 0;
                      return (
                        <tr key={i.id} className={css.inv}>
                          <td>
                            <div><strong>{i.vendor ?? "—"}</strong> · {refund ? "Refund" : receiptOnly ? "Receipt" : `Invoice ${d(i.invoiceNumber)}`} · {d(i.invoiceDate)}{i.description ? ` · ${i.description}` : ""}</div>
                            <div className={css.pays}>
                              {pays.length === 0 ? <span className={css.warn}>No payment found</span> : pays.map((p) => (
                                <span key={p.id}>{num(p.amount) < 0 ? "Refunded" : "Paid"} {fmt2(Math.abs(num(p.amount)))} on {d(p.paymentDate)}{p.paymentMethod ? ` by ${p.paymentMethod}` : ""}</span>
                              ))}
                              {receiptOnly && !refund && <span className={css.note}>No invoice on file</span>}
                            </div>
                            <form action={moveInvoice} className={css.move}>
                              <input type="hidden" name="invoiceId" value={i.id} />
                              <select name="budgetLineId" defaultValue={i.budgetLineId ?? ""} aria-label="Move to sub-category">
                                {sortedLines.map((l) => <option key={l.id} value={l.id}>{lineLabel(l)}</option>)}
                              </select>
                              <button type="submit">Move</button>
                            </form>
                          </td>
                          <td className={css.num}></td><td className={css.num}>{fmt2(i.due)}</td><td className={css.num}>{fmt2(i.paid)}</td><td className={css.num}>{fmt2(i.open)}</td>
                        </tr>
                      );
                    }),
                  ]),
                ])}
              </tbody>
            </table>
          )}
        </section>
      ))}

      {unassigned.length > 0 && (
        <section className={css.section}>
          <h2>Not yet categorized</h2>
          <ul>{unassigned.map((i) => <li key={i.id}>{vendorName(i.vendorId)} · {d(i.invoiceNumber)} · {fmt2(i.due)}</li>)}</ul>
        </section>
      )}

      <section className={css.section}>
        <h2>Fix categories</h2>
        <p className="muted">Rename a sub-category or move it to another category or to hard costs. To move one contract or invoice, use the box under it above.</p>
        <table className={css.table}>
          <tbody>
            {sortedLines.map((l) => (
              <tr key={l.id}><td>
                <form action={editLine} className={css.edit}>
                  <input type="hidden" name="lineId" value={l.id} />
                  <select name="costClass" defaultValue={l.costClass ?? "Soft"}>{CLASSES.map((c) => <option key={c}>{c}</option>)}</select>
                  <input name="category" defaultValue={l.budgetBucket ?? ""} aria-label="Category" />
                  <input name="sub" defaultValue={l.description} aria-label="Sub-category" />
                  <button type="submit">Save</button>
                </form>
              </td></tr>
            ))}
            <tr><td>
              <form action={addLine} className={css.edit}>
                <select name="costClass" defaultValue="Soft">{CLASSES.map((c) => <option key={c}>{c}</option>)}</select>
                <input name="category" placeholder="New category" aria-label="New category" />
                <input name="sub" placeholder="Sub-category" aria-label="New sub-category" />
                <button type="submit">Add</button>
              </form>
            </td></tr>
          </tbody>
        </table>
      </section>

      <section className={css.section}>
        <h2>Import costs from a spreadsheet</h2>
        <p className="muted">Columns: Record Type (Contract, Invoice or Payment), Cost Class, Category, Sub-category, Vendor, Reference, Date, Amount, Pays Invoice #, Method, Description, Source File, Notes. Importing the same file twice adds nothing.</p>
        <form action={importCosts} className={css.edit}>
          <input type="file" name="file" accept=".xlsx,.csv" aria-label="Cost spreadsheet" />
          <button type="submit">Import</button>
        </form>
      </section>
    </>
  );
}
