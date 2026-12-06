# Security update: dependencies and Node

Date: 01122026. Main doc for this change. Findings: `ibb_shop_release/docs/01122026/cve_audit.md`. Not committed or released yet.

## Done

- `pnpm update`: all direct dependency ranges in `package.json` were raised. Security relevant: body-parser 2.4.0 (CVE-2026-111181), engine.io 6.6.13 (CVE-2026-137200), multer 2.5.0, qs 6.17.1, vite 8.4.0.
- Removed dev dependency `@nestjs/mau`, the source of the old undici and tmp. The `deploy` script (`nest deploy`) uses it and was kept: run interactively, the Nest CLI offers to reinstall it; non-interactively it fails. Nothing found in CI, Dockerfile or the release repo runs it.
- Node 24.22.1 -> 24.22.3 in `Dockerfile` and `volta.node`.

## Verified

- `pnpm audit`: one moderate left, uuid 8.3.2 through exceljs. Accepted for now (affects v3/v5/v6 with a caller buffer).
- Lint (same 2 warnings as before), build, 285 unit tests, `--prod` install, Docker build.
- Booted the image against a throwaway database: 17 migrations applied, `/api/health` 200, socket.io handshake, argon2 and sharp work. A gzip body with trailing bytes returned 400 and repeated aborted upgrade requests left the process running (not compared against the old image).

## Not verified / pending

- `pnpm test:e2e` fails the same way before and after: stale scaffold test (`test/app.e2e-spec.ts`) that cannot load the TypeScript migrations.
- Logged-in flows, S3 upload/download and the Excel exports were not exercised in the running app.
- Local Node is still 24.22.1. Commit, release, then bump `versions.env`.
