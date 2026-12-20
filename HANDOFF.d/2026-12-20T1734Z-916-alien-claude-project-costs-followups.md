---
issue: none                           # personal single-owner app; no issue tracker is in use here
status: OPEN
owner: claude/project-costs-followups
---

# Handoff: 916Flow project costs, open follow-ups

> This repository is PUBLIC. Amounts, invoice numbers and bank details are deliberately left out.
> They are in the app itself (https://916flow.alberthazan.com/costs), in Albert's private house folder,
> and in the next-session prompt Albert was given in chat on 2026-12-20.

## 0. Business decisions only the owner can make

Ask these together, in one message, before starting. None of them blocks step 1.

A wrong guess is recoverable:
1. **Is the March 2026 ACD&E charge the only architectural one?** Recommendation: yes. Move that one to Architect and leave the rest under Expeditor. The evidence is in section 5.
2. **Was the second half of that March 2026 ACD&E fee ever billed or paid?** No bill or payment for it has been found in the house folder. Recommendation: treat it as not yet billed.
3. **When and how was the open Derman Engineering invoice paid?** Albert said on 2026-12-20 that it is not paid yet. Record it only when he gives the date and method.

Already settled, do NOT re-ask:
- The solar deposit is a hard cost (2026-12-20).
- The small January 2026 city filing fee was paid by Albert, not by the expeditor. The account is unknown, and it stays in the total (2026-12-20).
- The spring 2026 city refund check settles the fees paid twice in January 2026 (2026-12-20).
- Soft costs split into Architect; Expeditor (engineering, city fees, expeditor fees, others); Interior designer; anything else.

## 1. What this application is

916Flow is Albert Hazan's private home-renovation control app: budget, design, procurement, schedule, payments. The house being tracked is called "916"; it is still in permitting.
It is a Next.js app with Drizzle and Postgres. Code: https://github.com/u2giants/916-flow. Live: https://916flow.alberthazan.com.
It runs in Coolify (https://coolify.designflow.app, app `homebuild-web`, uuid `bbew86cvjsvklllktr6rubqe`). Each merge to `main` deploys by itself.

People: Francis Sun Architects was the first architect. ACD&E Group (contact Menachem Moster) is the expeditor and later took over the architect's role. Derman Engineering is the structural engineer. DOB is the NYC Department of Buildings. "Applicant of record" is the licensed professional who signs and seals the plans filed with the DOB.

## 2. What we set out to do, and why

Turn on automatic checks, move the site to its new address, then start tracking the money: hard and soft costs, with invoices matched to payments. Albert said he would correct the first categorisation. The ACD&E correction below came while the session was closing, so it was looked up but not applied.

## 3. Current state (2026-12-20)

Done, merged and live:
- Automatic checks: https://github.com/u2giants/916-flow/pull/7
- New address, and the README: https://github.com/u2giants/916-flow/pull/8
- Project Costs page and import: https://github.com/u2giants/916-flow/pull/9
- Refunds shown as refunds: https://github.com/u2giants/916-flow/pull/10
- The house's contracts, invoices and payments are loaded in the live app, and the paid totals matched the source sheets.

Not started:
- Moving the ACD&E architectural charge (step 1).
- Any way to move a contract between sub-categories (step 2).

Not proven: 1Password autofill on the new address. The saved login was updated, and Albert said he got in, but not whether autofill did it.

## 4. Tried, and did not work

- **Re-importing a corrected row does not move a record.** The import skips a record it already has. See https://github.com/u2giants/916-flow/blob/main/lib/import/costs.ts#L90-L102
- **Renaming the sub-category is the wrong fix.** "Fix categories" renames the whole sub-category, so every ACD&E expediting charge would move too.
- The January 2026 city fee was searched for by amount, and as a fee plus card surcharge, in the loaded Chase, Capital One and Fidelity records. No match. Do not repeat this unless new accounts are loaded.
- Many house PDFs have garbled text (the ACD&E contract is one). Render the pages to images and read those.
- 1Password references fail when the item title contains parentheses. Use item IDs.
- Coolify's deploy call refuses GET. Use POST.

## 5. Findings: the move from Francis Sun to ACD&E

Albert asked whether the contract, invoices and payments for ACD&E's architectural work are there.

- **Contract:** no separate signed agreement was found in the house folder. The terms appear only as the wording of the March 2026 ACD&E invoice: applicant of record, addressing architectural objections, and changes to the walls. It gives a total fee, half due then and half "at resubmission to the DOB".
- **Invoice:** one, for the first half, dated 2026-03-24.
- **Payment:** one Zelle, 2026-03-26, for the full first half. The ACD&E receipt names that invoice.
- **Second half:** no invoice and no payment found in the house folder.
- **Timing fits the changeover:** Francis Sun's last invoice is dated 2026-03-05 and was paid 2026-03-24. Plan sets from May 2026 on are named for ACD&E/Moster.
- **Why the other ACD&E charges look like expediting:** the August 2025 contract covers expediting, and says plans prepared and sealed by the applicant of record are "not included".
- In the app, the invoice, its payment and the contract amount all sit under Soft > Expeditor > Expeditor fees. The first import put them there by mistake.
- The invoice file is in the house folder's Expeditor subfolder, not the Architect one.

Other things noticed, not acted on:
- The ACD&E receipt of 2026-06-02 shows a small balance still due. It is not known what it is for.
- The first ACD&E retainer payment is recorded as 2025-09-08; the bank shows 2025-09-03.
- Two files carry the same invoice numbers and amounts as real house invoices but describe different services: `Park_CPSIA_Invoice_1525` (compare the Park Environmental invoice) and `2026-07-02 Walmart carbon_offset_invoice_v4 Copy` (compare the Samba Energy solar invoice). They were left out of the costs. Why they exist is not known.
- Also left out: contractor, window and HVAC quotes (quotes only), and an EK Engineering bill for POP software work.

## 6. Exact next steps

1. On https://916flow.alberthazan.com/costs add the sub-category Soft > Architect > "Applicant of record (ACD&E)", then use "Move invoice" on the 2026-03-24 ACD&E invoice. The payment follows its invoice.
   You'll know it worked when that invoice and its payment show under Architect, and the overall billed and paid totals have not changed.
2. Let a contract be moved the same way, then move the matching ACD&E contract record. Copy the pattern of the invoice action at https://github.com/u2giants/916-flow/blob/main/app/costs/page.tsx#L33-L34 and apply it to `commitments.budgetLineId`.
   You'll know it worked when Architect shows the ACD&E fee as contract with half of it paid, Expeditor's contract figure drops by the same fee, and the total contract figure is unchanged.
3. Look for the second-half bill or payment, and any written agreement, in Albert's email and in the bank records after 2026-03-26.
   You'll know it is settled when it is recorded under Architect, or Albert has confirmed that it has not been billed.
4. When Albert gives the date and method, record the Derman payment against its open invoice.
   You'll know it worked when no invoice shows as open.
5. Correct the first ACD&E retainer payment date to 2025-09-03.
   You'll know it worked when the app's date matches the bank.
6. Tell Albert about the small ACD&E balance and the two look-alike invoice files in section 5.
   You'll know it is settled when he has said what, if anything, to do about each.

## 7. Constraints and gotchas

- The repository is public. Never commit cost sheets, invoices, statements or real amounts.
- This Next.js version differs from the usual one. Read https://github.com/u2giants/916-flow/blob/main/AGENTS.md before writing code.
- Work in a separate worktree, open a PR, and merge after the `build` check passes.
- Note the current values before changing live records.
- The local copy's /dashboard page was failing on 2026-12-18 because its local database is out of date; the live site was fine.

## 8. Access and environment

- 1Password vault `vibe_coding`: site login item `5jgd5lvbq7ua53ygp74rmotnei`; Coolify API token item `c44ghscsnug2xvvrzzp3on7mme`.
- Bank and card records: the private albert-statements database, read-only role `statements_ro_916flow`, password in item `cn5hbojcg2ccu5h7qb2kjmj6m4`. Its rules: https://github.com/u2giants/albert-statements
- GitHub: the `gh` login on machine 916-alien has the `workflow` scope.
- Source documents: the house's "Rebuild" folder on Albert's NAS personal share.

## 9. Open questions and risks

- Moving the invoice without the contract (step 1 without step 2) leaves Architect showing a payment with no contract. Do both in one sitting.
- If Albert counts other ACD&E charges as architectural, his word overrides section 5's reading of the August 2025 contract.
- The 2026-12-18 handoff for the checks and the new address was retired with this one. Its work is done; its loose end, autofill, is in section 3.
