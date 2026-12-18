# Handoff — automatic checks + new domain (916Flow)

## 1. Goal
(a) Turn on GitHub automatic checks for u2giants/916-flow. (b) Move the live site from homebuild.designflow.app to **916flow.alberthazan.com** (Albert's decision, 2026-12-18 ~2:00 AM EST).

## 2. Done this session (all merged to main and live, verified /version.json = 5020e4d)
PR #1–#5: 1Password-fillable sign-in (/login form, cookie `916flow_session`), redesigned new-house page, US address picker (Photon search + Leaflet map), full HomeBuild→916Flow rename in app text. Coolify unused app deleted; project lists only homebuild-web and homebuild-db.

## 3. Not done — (a) automatic checks
- The checks file is committed on LOCAL branch `ci-checks` (machine xps, not pushed). Content: on pull_request + push to main; Node 22; `npm ci`; `npx tsc --noEmit`; `npm run lint` (continue-on-error); `npm run build`.
- Push failed: gh token (account u2giants) lacks `workflow` scope. `gh auth refresh -h github.com -s workflow` device code expired before Albert finished GitHub's 2FA "Confirm access" step ("context deadline exceeded").
- Next: run `gh auth refresh -h github.com -s workflow` again, drive the device page in Albert's Chrome, have Albert enter only his 2FA code IMMEDIATELY (code lasts ~15 min). Then push `ci-checks` (or recreate the file if on another machine), open PR, confirm the check run passes, squash-merge.

## 4. Not done — (b) domain 916flow.alberthazan.com (deferred by wrap-up scope freeze)
- DNS: add A/CNAME for 916flow.alberthazan.com → hetz 178.156.180.212 (find who hosts alberthazan.com DNS; check 1Password vibe_coding for registrar/Cloudflare creds).
- Coolify (https://coolify.designflow.app, project "916 Flow (HomeBuild)", app homebuild-web uuid bbew86cvjsvklllktr6rubqe): add the new domain, redeploy, confirm TLS. Keep the old domain redirecting until verified.
- 1Password Login item 5jgd5lvbq7ua53ygp74rmotnei: update URL to https://916flow.alberthazan.com/login and username to 916flow so Chrome autofill matches.
- Update README live URL. Optionally rename Coolify project/app names away from "homebuild".

## 5. Verify
Check run green on the PR; `https://916flow.alberthazan.com/version.json` returns main SHA; /login autofills from 1Password.

## 6. Tried and failed
Coolify API/SSH unreachable from xps → use Chrome dashboard. Coolify delete needs Albert's password (he types it). Device-flow code expires fast — don't let the 2FA step wait.

## 7. Known local-only issue
Local /dashboard 500 (stale local PGlite missing attention_followups); production fine.

## 8. Secrets
None new. Site password in 1Password vibe_coding (Login item above).

## 9. Files
https://github.com/u2giants/916-flow/blob/main/README.md ; https://github.com/u2giants/916-flow/blob/main/proxy.ts ; https://github.com/u2giants/916-flow/blob/main/app/login/route.ts
