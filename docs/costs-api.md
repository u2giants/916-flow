# Changing costs without the website

`scripts/costs.mjs` reads and changes invoices and payments on the live site directly. AI sessions use this instead of
driving a browser. It calls `/api/costs`, which sits behind the same password as the site.

This repository is public: never commit a changes file, an amount or a vendor's details.

## Running it

The password goes in `FLOW_PASSWORD`. Take it from 1Password at run time with the 1Password `op_run` tool and never print it.
The reference is `op://vibe_coding/916Flow site login - 916flow.alberthazan.com/password`.

```
node scripts/costs.mjs show "vendor name"          # contracts, invoices, payments, categories
node scripts/costs.mjs change < changes.json        # preview: says what would change, saves nothing
node scripts/costs.mjs change --save < changes.json # saves
```

Set `FLOW_PROJECT` to the house name when there is more than one house. `FLOW_URL` points it at another copy of the app.

Always: show the vendor, preview, read the preview, save, then show again.

## Changes

The input is a JSON list. The whole list is saved together or not at all.

```json
[
  { "action": "replace_invoice", "vendor": "Example Engineering", "invoice": "A-1", "date": "2030-01-15", "amount": 900 },
  { "action": "add_payment", "vendor": "Example Engineering", "invoice": "A-1", "date": "2030-01-16", "amount": 900,
    "method": "Zelle", "reference": "bank transaction number", "notes": "Source: file name" }
]
```

| Action | Required | Optional |
|---|---|---|
| `add_invoice` | vendor, invoice, date, amount, category | received, type, description, notes, new_vendor |
| `replace_invoice` | vendor, invoice, and what changes | date, received, amount, description, notes, category |
| `add_payment` | vendor, invoice, date, amount | method, reference, status (Cleared or Issued), notes |
| `update_payment` | id (from `show`), and what changes | date, method, reference, status (Void cancels it), notes |

- `replace_invoice` corrects the existing invoice in place. Use it when a vendor reissues the same invoice number.
- `add_invoice` refuses a number the vendor already has. `new_vendor: true` creates the vendor if it is missing.
- `add_payment` refuses a repeat (same reference, or same date and amount) and anything above the open balance.
- Category is written as `show` prints it: `Soft > Category > Sub-category`.
- Contracts, new categories and refunds still go through the spreadsheet import on the Project Costs page.

Every saved change is in the audit log under "Costs API".
