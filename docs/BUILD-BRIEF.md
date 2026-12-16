# HomeBuild rebuild — module brief

Goal: a working, house-neutral copy of the HomeBuild app. Same structure, look and
behaviour as the original, but every page shows data from the database for the
**currently selected house** (project). Nothing about any particular real house may
appear in code, copy, seeds or comments.

## Reference material (local only — never copy into the repo)
- Captured pages of the original app: `D:/repos/temp/HomeBuild/capture/pages/<route>/index.html`
  (rendered HTML of each page, one example per page type).
- Compact view of a page's markup:
  `python C:/Users/ahazan2/AppData/Local/Temp/claude/s/812959874522/scratchpad/skeleton.py D:/repos/temp/HomeBuild/capture/pages <route> 30000`
- Text outline of all pages: `C:/Users/ahazan2/AppData/Local/Temp/claude/s/812959874522/scratchpad/outline.txt`
  (sections start with `######## /route`).

The captured pages contain one real house's private data (names, address, vendors,
money). Use them only to learn layout, sections, columns, labels, filters, forms
and calculations. **Never** copy names, addresses, vendor names, room names,
amounts, dates, IDs or any other record values into code. Generic UI wording
(headings, column titles, help text) is fine.

## Stack (already set up — read before writing)
- Next.js 16 App Router (`node_modules/next/dist/docs/` — APIs differ from older versions;
  `params`/`searchParams` are Promises). Server components + server actions. No `cacheComponents`.
- Drizzle ORM. `import { getDb, schema } from "@/lib/db/client"`.
- Current house: `import { requireProject } from "@/lib/project"` → call first in every page.
- Core tables already exist in `lib/db/schema/core.ts` (projects, rooms, costCodes, vendors,
  budgetLines, estimates, estimateLines, finishItems, procurementItems, scheduleTasks,
  scheduleLinks, importRuns, auditLog). Read it. Reuse these; do not change them — if a core
  column is truly missing, note it in your report instead.
- Styling: the original CSS is imported globally (`app/original-css/*.css`). Reuse the **exact
  class names** from the captured HTML (e.g. `payments-module__1AjZGW__cards`, `panel`,
  `metric-card`, `table-wrap`, `eyebrow`, `small-button`, `primary-button`, `empty-card`).
  That is what makes pages look identical. Do not write new CSS unless unavoidable; if you must,
  put it in `app/<your-first-route>/module-extra.css` and import it from that page.
- App shell / sidebar already exist (`components/AppShell.tsx`). Do not edit shared files:
  `components/AppShell.tsx`, `lib/nav.ts`, `app/layout.tsx`, `app/globals.css`, `lib/db/schema/core.ts`,
  `lib/db/schema/index.ts`, `lib/import/*`, `app/data/*`, `package.json`.

## Your files
- Pages under the routes listed in your assignment (`app/<route>/page.tsx`, detail pages
  `app/<route>/[id]/page.tsx`, route handlers for exports).
- New tables: only in `lib/db/schema/<module>.ts` (already exists as a stub, replace its body;
  import helpers `id, created, money, projectRef` from `./core`). Every table has `projectId: projectRef()`.
- Queries/helpers: `lib/queries/<module>.ts`. Components: `components/<module>/`.

## Behaviour rules
- Every list page: real data from the DB for the current house, the same columns/filters/
  search/summary cards as the original, computed totals, and a clear empty state
  (`empty-card`) pointing to Data Bridge (`/data`) or the page's own add form.
- Where the original lets the owner add/edit/change status (forms, buttons), implement it with
  server actions that write to the DB and `revalidatePath`. Log meaningful changes to
  `schema.auditLog` (actor "Owner").
- Detail pages (`[id]`) must 404 (`notFound()`) when the record is not in the current house.
- Links between modules use the same URLs as the original.
- Uploads (photos, documents): store file metadata in the DB and the bytes under
  `public/uploads/<projectId>/` locally (keep it simple, note it in your report).
- No house-specific images. Use neutral placeholders (a CSS block) where the original shows renders.

## Testing (required before you report)
1. `cd D:/repos/916-flow`
2. Use your own embedded database so you don't collide with other builders:
   `PGLITE_DIR=./.data/<module> npm run db:push` (after creating tables), then
   `PGLITE_DIR=./.data/<module> npx next dev -p <your port>` in the background.
3. Create a house at `/projects/new`, import `samples/*.csv` via `/data`, add records through your
   own forms, and open every one of your pages — each must render with data and with an empty
   house, with no server errors in the dev log.
4. `npx tsc --noEmit` must show no errors in your files.
5. Stop your dev server when done.
Do not commit; the lead commits. Report: routes done, tables added, anything not built and why.
