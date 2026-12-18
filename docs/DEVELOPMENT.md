# Development and source release

RECURSE is a Vinext/Cloudflare D1 application with a Site-hosted stateless MCP endpoint. Supported production deployment is **ChatGPT Sites only**. See [security boundaries](../SECURITY.md).

## Local checks

Recommended Node.js: 24 LTS (the candidate was tested with Node 24; minimum Node 22.19). Use an empty workspace, a clean verified source copy, and npm.

```sh
npm run install:ci
npm test
npm run typecheck
npm run build
```

The 2.4.6 preview retains the dependency versions from 2.2.3. Reconsider the overrides for cross-spawn, esbuild and fflate on future upgrades. The first command installs locked dependencies; do not run two installers simultaneously. Do not use `npm audit fix --force` without reviewing the lockfile and running regressions. Where available, run both `npm audit` and `npm audit --omit=dev` and review results; automated audits are not complete security assurance.

Local preview: `npm run dev` runs the development server. Use the printed loopback link only. On the portable local profile, the simulated sign-in route `/signin-with-chatgpt?return_to=/` provides a synthetic local identity; never expose this preview publicly. Use the Sites workflow for hosted previews and real authentication. For a built local preview, `npm run start` runs loopback Wrangler. Apply the existing SQL migrations to a **fresh local** DB in order as needed, using the local config and persist directory; never rerun already-applied SQL or copy private runtime storage. Hosted publishing applies the tracked migrations to its own DB.

Files: `app/` UI, `lib/reviews.ts` review/MCP routes, `lib/review-lanes.ts` workflows, `lib/workspace.ts` private projects, `lib/research.ts` metadata, `drizzle/` migrations, `worker/index.ts` Worker entry, `tests/` test suite. The workspace registry stores editable project descriptions with stable project IDs. Folder views derive from existing relative file paths; existing files and revisions survive the additive registry migration. Workspace storage has no RECURSE-imposed project-count, file-count or per-file byte quota. D1 still stores one UTF-8 text file per row, so the provider’s row size and request/runtime limits apply; exporting large projects is also subject to browser memory and classic ZIP limits. Binary storage and server-side execution are not enabled. Self-contained HTML snapshots can run client-side in an opaque-origin, CSP-restricted iframe via /preview/:id and /play/:project. Publishing uses an owner-scoped compare-and-set pointer to immutable versions; rollback restores the pointer. External assets, network APIs, forms and persistent browser storage are not supported. Project deletion cascades to snapshots. The starter tooling, vendored assets and their notices remain in the tree to support the retained Sites template.

## Dashboard timing

The default `GET /api/reviews` response is still an array. The owner-scoped `?view=dashboard` response includes the server clock, recent runs and a pinned run if the newest has aged out of history. The latest start wins even if an earlier run resumes. The dashboard polls while visible and updates the active clock locally. `?view=usage` separately aggregates runs started in the last 30 days. Refreshing the page does not advance a run.

The timeline in `app/tracker.tsx` uses `runTimeline` in `lib/activity.ts`. The first stamp records registration. Each subsequent stamp freezes the time since the previous check-in. The current protocol has no callback after final dispatch. Only the client renders live time. The passive tracker asks for no extra model output.

## Staging a source release

1. Finish regression checks; commit the candidate in the **private** development repository.
2. Run `npm run release:export -- /absolute/path/to/new-empty-release-directory`. The destination must not exist and must be outside this checkout. The command reads the committed tree, not local caches, strips the Site identity from the hosting manifest, and rejects obvious sensitive strings, unexpected paths, and symlinks. It is a safety check, not a substitute for human review.
3. Inspect the exported files and manifest: only D1 binding DB, null R2 and MCP capability, with no existing Site project ID. Confirm no actual private Site address, account data, keys, logs, database files or Git history is present. Preserve third-party notices and finish the project license/branding review.
4. Initialize a **new** Git repository from the reviewed sanitized folder; never push this private repository's history. Before publishing, follow the [release acceptance checklist](RELEASE-CHECKLIST.md).
5. After approval, publish only the sanitized source. A stable tagged release should also provide a source ZIP and SHA-256 checksum after the acceptance checks pass. Keep the production Site owner-only, and never share its connection credentials or plugin.

The public release ZIP is a source artifact, not a built Worker archive, and should contain the full sanitized tree including hidden `.openai/hosting.json`. Every user needs brand-new Site registration from that source.
