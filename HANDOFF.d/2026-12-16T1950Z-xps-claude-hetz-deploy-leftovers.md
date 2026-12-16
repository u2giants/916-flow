# Handoff: HomeBuild (916-flow) hetz deploy — two leftovers

## 1. Goal
The house-neutral HomeBuild app runs at https://homebuild.designflow.app (hetz, Coolify project "916 Flow (HomeBuild)"). It is live and verified. Two small cleanups remain.

## 2. Current state (verified 2026-12-16 2:40 PM EST)
- Live /version.json git_sha = 2050fb89fbbb747e89a732da98b69c1e079d00b4 (origin/main at that time).
- Coolify app homebuild-web (uuid bbew86cvjsvklllktr6rubqe) builds this repo's Dockerfile; a GitHub webhook (id 725971903) redeploys on every push to main.
- Postgres: homebuild-db (uuid wybq2hgxm10faubgnyj9hlae); migrations in https://github.com/u2giants/916-flow/tree/main/drizzle apply at start.
- Uploads: persistent volume at /data/uploads.
- Site password: 1Password vibe_coding "HomeBuild site password - 916-flow on hetz Coolify (production)".

## 3. Open items
1. Empty leftover Coolify app "homebuild-web-unused-delete-me" (uuid 0xkol51m3dw5dj3va31cs7om) in the same project. DELETE via API returned 403 with the "Coolify API Token - Hetz production VPS" token. Next step: delete it with a token that has delete rights, or via the Coolify UI. Harmless meanwhile (no domain, never deployed).
2. 1Password "GitHub PAT - u2giants repo push access" returns 401 (expired). Because of that there is no GitHub Actions/GHCR pipeline; Coolify builds from source instead. Optional: regenerate the PAT with workflow scope and restore the GHCR flow (draft workflow was not committed).

## 4. Tried and failed
- Pushing .github/workflows/deploy.yml: rejected (local gh OAuth lacks workflow scope; PAT expired).
- First Coolify build: health check failed because Next listened on IPv4 only; fixed with HOSTNAME=:: in the Dockerfile.

## 5. Verify
curl https://homebuild.designflow.app/version.json shows the current main SHA; any other page returns 401 without the password.
