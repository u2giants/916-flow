# 916 Flow — HomeBuild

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

Re-importing an exported workbook updates the same records (the HomeBuild ID column).
Repeated rows without an ID are skipped, and bad values are listed in the import history.

Switch between houses with the selector in the top bar.

## Run locally

```
npm install
mkdir .data
npm run db:push
npm run dev
```

With no settings, data is stored in an embedded database under `.data/` and uploads under `.data/uploads/`.

## Host it

Set these environment variables, run `npm run db:push` once against the database, then deploy:

- `DATABASE_URL`: a Postgres connection string (for example a Supabase project).
- `BLOB_READ_WRITE_TOKEN`: Vercel Blob storage for photos, drawings and documents.
- `APP_PASSWORD`: locks the whole site behind a password prompt. Always set this when hosting;
  without it anyone with the address can see and change everything.

## How the code is organised

- `lib/db/schema/` — database tables (`core.ts` holds the shared ones; one file per area).
- `lib/import/` — spreadsheet import and export.
- `app/<route>/` — one folder per page, with the same addresses as the original app.
- `app/original-css/` — the original visual styles.
- `docs/BUILD-BRIEF.md` — conventions for adding or changing pages.
