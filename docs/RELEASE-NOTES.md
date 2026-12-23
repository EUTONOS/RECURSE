# Upcoming source update: first-pass search

All workflows now ask agents to look beyond the first lead and discover the relevant connected source when it could change the result. This changes first-pass tool discovery guidance, not the review sequence, tool input schema, saved Dot instructions, or database. Plugin metadata version 4 flags the refreshed discovery text to clients with an older cached connection.

# RECURSE 2.5.2 source preview

The mode picker and help show the same ranges as the server: Pro uses five passes with 5–10 questions per pass, Ultra seven with 6–15, and each Persistent pass uses 5–10 base questions plus at least two researched follow-ups. The private tracker and Recent activity display blocker reports separately from ordinary passes, including final investigation and held/cleared states. These are reports, not evidence the agent did the work. See the [release checklist and change map](RELEASE-CHECKLIST.md).

This is an app and documentation update, not a new MCP contract or instruction template. It adds no migration and requires no client reinstall. Hosts still need to refresh an already-stale connector before the newer blocker actions are callable.

# RECURSE 2.5.0 source preview

A real Persistent blocker now preserves the interrupted pass through four distinct researched attempts and one final targeted investigation. Verified fixes return to that pass immediately; otherwise the lead gets the evidence and the run stays pending. The first successful review call carries applicable, typed compatibility notices, with a private dashboard fallback. See [release updates](RELEASE-UPDATES.md) for exactly what the GitHub check observes and what still requires a normal owner-controlled deployment. Pro/Persistent ask 5–10 base questions, Ultra 6–15. No client installation or instruction is changed by the checker.

# Optional RECURSE use in Dot (2.4.7 source candidate)

A connected native Dot agent can call RECURSE on a delegated task without an @ mention. Auto is the default when no depth is requested; an explicit mode in the task takes precedence. The [optional Dot instruction](SETUP.md#optional-dot-default) requests this behavior without granting access. Direct chat selection still works. A matching run verifies that one invocation, not every account or agent.

# RECURSE 2.4.4 — public source preview

Every mode asks the model to design and run an additional targeted check where authorized and feasible. Each workflow includes a concrete way to challenge the result. Persistent recovery also checks for failures the workaround may hide. All 104 tests passed. Live model adherence remains unverified.

---

# RECURSE 2.4.3 — public source preview

December 18, 2026

- Persistent generates and investigates at least two follow-up questions on each pass and pursues unexpected discoveries. It checks each material finding with a thought experiment and actual evidence when available, tracks coverage internally and tries to disprove the strongest claims and weakest-covered requirements at closing. The blocker assignment also encourages follow-up investigation.
- Existing continue and closing calls, run logging, and database schema are unchanged. No new question or answer payload is required.
- All 103 automated tests, TypeScript and production build passed. Fresh-account setup and actual model adherence remain unverified.

---

# RECURSE 2.4.2 — public source preview

December 18, 2026

- Persistent mode (`per`, `pers`, `persistent`, `persistence`) repeats the work loop until the model calls `final_review`. The closing review may send it back to work. Blocker or pause reports request troubleshooting without advancing the pass.
- The tracker displays open-ended Persistent check-ins and closing reviews along with fixed-depth runs.
- Start retries use a model-generated random key, scoped to the signed-in owner. Concurrent retries or a lost start response with the same arguments recover the existing run instead of adding another. Legacy cached schemas without keys retain the prior recovery instructions. No new database migration is required.
- Reference checking accepts older DOI formats with reserved characters and safely encodes them when contacting the public providers. Resolver URLs must encode reserved characters.
- The owner-private update deployed successfully. All 102 automated tests, the TypeScript check, production build and diff check passed. Fresh-account installation and client smoke tests remain pending.

Follow the [update steps](SETUP.md#update-or-uninstall) to retain your own database and plugin. See the [release checklist](RELEASE-CHECKLIST.md).

---

# RECURSE 2.3.1 — public source preview

December 18, 2026

## New since 2.2.3

- Select RECURSE and type `ultra` for seven passes. After the first five, the model tries to disprove up to two important claims or design assumptions. It then reconciles the evidence and reports what changed and what it could not verify. Auto still chooses Medium through PRO.
- Each pass requests 2–5 questions for Medium through Extra High, 3–10 for PRO and 4–15 for Ultra. The model decides how deeply to investigate each question and follows up on findings. It compares predictions with observations in all six workflows.
- Coding passes distinguish architecture, implementation, recovery tests and review. A thought experiment can suggest a test. Only an actual test can supply its result.
- Home shows the latest run until another starts. It highlights the current assignment and freezes each measured time at the next check-in. Older timelines are available in Recent activity.
- Usage shows 30-day totals, most-used depth, average tracked time and the share of runs that reached the final prompt. These measures use the existing records. They require no additional model calls.

## Updating an existing installation

Follow the [update steps](SETUP.md#update-or-uninstall) to keep your own Site, database and plugin. This update requires no new SQL migrations. The default activity endpoint still returns the recent list. The new dashboard and usage views require the same signed-in owner.

The first check-in registers pass 1. Sending the final assignment ends tracking. Medium has no interval to time. Final prompt delivery cannot verify that the model finished the work. Recovery in the original chat remains available for 24 hours after the last progress update.

The [release checklist](RELEASE-CHECKLIST.md) separates the automated checks from fresh-account testing.

---

# RECURSE 2.2.3 — public source preview

- One ChatGPT plugin, named **RECURSE**. Select it with `@`; Auto is the default, and `med`, `high`, `xhigh` or `pro` select 2, 3, 4 or 5 passes. No custom instruction or separate personal skill is required.
- Six task workflows: research, coding, debugging, review, planning and general. Each uses staged assignments; the final assignment requests reconciliation without another check-in.
- Recent activity, explicit/Auto depth indicators, pass counts, diagnostics, and 24-hour recovery of interrupted runs. Dashboard progress confirms prompt issuance, not final execution.
- Optional public reference metadata checker and private text/code workspace with revision checks, editable files and ZIP export.
- One private Site and fresh database per adopter; a short agent-led installation prompt, built-in test page, and current dashboard screenshots.
- The public preview starts from the owner-tested 2.2.2 feature version. Its dependency lockfile is upgraded to address development/build advisories. The full audit on December 17, 2026 reported zero known advisories; keep the private deployment/authentication boundary and re-audit on updates.
- Verified on a clean local install: 78 automated tests, TypeScript check, Worker build and a built-Worker smoke test against fresh local D1, including all eight modes, seven tools, dashboard rendering and record isolation.
- MIT license for the RECURSE source with existing third-party notices retained. No maintainer deployment ID, Site URL, credentials, run records or private repository history are included.

The public preview has not been proven on every user's account, mobile client or desktop client. See the [release acceptance checklist](RELEASE-CHECKLIST.md).
