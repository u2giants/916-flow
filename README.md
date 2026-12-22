# 916Flow

A home-renovation control app: budget, design choices, finishes, procurement,
schedule, field, payments and owner reporting for one or more houses.
Nothing in this repository belongs to any particular house. Each house is a
project you create, then fill by uploading its spreadsheets.

## Start a house

1. Open the app and choose **+ New house…** in the top bar (or go to `/projects/new`).
2. Go to **Admin → Data Bridge** (`/data`) and upload the house's spreadsheets, in this order:
   Rooms & Areas, Vendors, Owner Budget, GC Estimate, Finish Schedule, Procurement, Schedule.
3. Download any template from Data Bridge to see the exact columns. Excel (.xlsx) and CSV both work.
   Examples with made-up data are in `samples/`.

Re-importing an exported workbook updates the same records (the 916Flow ID column).
Repeated rows without an ID are skipped, and bad values are listed in the import history.

Switch between houses with the selector in the top bar.

## Project costs

**Money → Project Costs** (`/costs`) shows Hard and Soft costs by category and sub-category: contract, billed, paid, open.
Its spreadsheet import (`lib/import/costs.ts`) takes one row per record, with these columns: Record Type (Contract, Invoice or Payment),
Cost Class, Category, Sub-category, Vendor, Reference, Date, Amount, Pays Invoice #, Method, Description, Source File, Notes.

- Importing the same row again skips it; it does not change or move the existing record.
- A payment with no matching invoice creates a receipt-only invoice for the same amount.
- A refund is a Payment with a negative Amount and no "Pays Invoice #". Totals are after refunds.
- Invoices and contracts can be moved between sub-categories on the page. An invoice takes its payments with it; a contract moves alone.
- A wrong payment date is corrected on the invoice's own page (Money → Payments).

Adding or correcting invoices and payments from a script, without the website: [docs/costs-api.md](docs/costs-api.md).

What ACD&E's contract includes, and how to check their invoices: [docs/acde-contract.md](docs/acde-contract.md).

This repository is public: never commit cost sheets, invoices, statements or real amounts.

## Run locally

```
npm install
mkdir .data
npm run db:push
npm run dev
```

With no settings, data is stored in an embedded database under `.data/` and uploads under `.data/uploads/`.

## Hosting

Live at https://916flow.alberthazan.com (hetz server, Coolify project "916Flow").
Coolify builds this repo's Dockerfile on every push to `main` (GitHub webhook) and
checks `/version.json`. The database is a Postgres container in the same Coolify project;
the app applies `drizzle/` migrations on start. Uploads live on a persistent volume at `/data/uploads`.

Environment variables (set in Coolify):

- `DATABASE_URL`: Postgres connection string.
- `APP_PASSWORD`: locks the whole site behind a password prompt (stored in 1Password as
  "916Flow site login - 916flow.alberthazan.com").
- `UPLOAD_DIR`: where uploaded files are kept (`/data/uploads`).
- Optional `BLOB_READ_WRITE_TOKEN`: store uploads in Vercel Blob instead.

After changing a table in `lib/db/schema/`, run `npx drizzle-kit generate` and commit the new file in `drizzle/`.

## How the code is organised

- `lib/db/schema/` — database tables (`core.ts` holds the shared ones; one file per area).
- `lib/import/` — spreadsheet import and export.
- `app/<route>/` — one folder per page, with the same addresses as the original app.
- `app/original-css/` — the original visual styles.
- `docs/BUILD-BRIEF.md` — conventions for adding or changing pages.
