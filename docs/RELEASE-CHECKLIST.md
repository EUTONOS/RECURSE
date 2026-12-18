# Release acceptance checklist

Use a fresh source export and a separate private test instance. Do not test a new-person install by reusing the maintainer's live Site.

**Candidate status (December 17, 2026): 2.2.3 public source preview; not a certified stable release.** The predecessor 2.2.2 lockfile reported 28 findings in the full development/build audit, including two critical findings. After upgrading the managed framework and build dependencies, applying specific patched transitive overrides, and regenerating the lockfile, the full npm audit reports zero known advisories. Recheck before deploying; development and production classification and audits do not prove absence of exploitable bugs. Keep local development on loopback and never expose the standalone Worker.

## Automated and source checks

- [x] All 78 tests, TypeScript check, clean install, Worker build, and diff check pass on the candidate. A built Worker ran against a fresh isolated local D1 database: all eight modes, seven tools, dashboard rendering, owner isolation and anonymous rejection passed.
- [x] Review dependency audit results and address material findings: full npm audit reports zero known advisories.
- [x] Verify sanitized source export has no private Site/project/plugin ID or URL, credentials, runtime storage or original Git history. The owner-supplied dashboard images contain permitted timestamps and progress, not Site URLs or run IDs; embedded image metadata was removed.
- [ ] Retained-template import works into a new empty project directory, including the D1/MCP declarations and SQL migrations.
- [x] Maintainer approved MIT source release and supplied the current dashboard images; existing third-party notices are preserved.
- [x] Read README and setup steps from a first-time adopter's perspective. No dependency on maintainer's plugin or Site.

## Real product smoke test (not replaced by local tests)

- [ ] A user on an eligible account creates a different, private Site using the exact candidate ZIP; database and plugin are newly provisioned; dashboard starts empty.
- [ ] Install/connect own plugin; check start_review with four fixed and four automatic modes, submit/resume, reference check and workspace tools (seven tools total). Verify the tool schema includes the required lane field.
- [ ] Try Medium (2/2), High (3/3), Extra High (4/4), PRO (5/5), and Auto; inspect the returned workflow. Test one research lead and one coding plan/build/test review. Confirm selecting the plugin without a depth prefix uses Auto, and an ordinary unselected message does not start a run.
- [ ] Simulate an intentionally interrupted review, resume in the original chat, recover a final assignment once, and test overlapping separate chats. Verify no duplicated check-ins or cross-run progression.
- [ ] Open dashboard history, verify final-prompt semantics, dates, filters, expandable diagnostics and setup instructions.
- [ ] Use only synthetic project data: create/save/read, revision conflict, draft restore, ZIP export, and recover before removal; no sensitive files. Check public reference lookup and its error handling.
- [ ] Install/mention the same owned plugin on phone and desktop in supported ChatGPT/Codex surfaces. Confirm actual fresh conversations see the current tool schema and stage progression; record any model/client refusal, omission, or approval requirements.
- [ ] Sign out/verify private access gate; another signed-in account must not be able to view or use the instance. Do not share its private plugin or credentials.

Only after these checks, the maintainer's approval, and license clearance should the source be labeled a stable production release. Local tests cannot certify agent adherence, full client availability or output quality.
