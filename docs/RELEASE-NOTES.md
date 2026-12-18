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
