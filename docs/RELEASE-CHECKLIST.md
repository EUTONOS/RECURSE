# Release acceptance checklist

Use a fresh source export and a separate private test instance. Do not test a new-person install by reusing the maintainer's live Site.

**Prior baseline: 2.4.6 public source preview · December 18, 2026.** The checked results below are historical, not acceptance of the current candidate.

The dependency versions match the 2.2.3 preview. Recheck advisories before deployment. Keep local development on loopback and the hosted Site private.

## Automated and source checks

- [x] 104 automated tests, TypeScript check, Worker build and diff check. Coverage includes Persistent first-pass, follow-up, work, recovery and skeptical closing instructions across all six lanes, fixed and Persistent workflows, final handoff, concurrent start retries and loss of response, DOI parsing, resume, timing, history and usage isolation.
- [x] Review dependency audit results. The prior 2.3.1 release audit reported zero known advisories on December 18, 2026. The dependency versions are unchanged. Recheck on installation.
- [x] Verify sanitized source export has no private Site/project/plugin ID or URL, credentials, runtime storage or original Git history. The owner-supplied dashboard images contain permitted timestamps and progress, not Site URLs or run IDs; embedded image metadata was removed.
- [ ] Retained-template import works into a new empty project directory, including the D1/MCP declarations and SQL migrations.
- [x] Keep the existing MIT license, third-party notices and approved earlier screenshots. The tracker illustration uses sample values.
- [x] Read README and setup steps from a first-time adopter's perspective. No dependency on maintainer's plugin or Site.

## Real product smoke test (not replaced by local tests)

- [ ] A user on an eligible account creates a different, private Site using the exact candidate ZIP; database and plugin are newly provisioned; dashboard starts empty.
- [ ] Install/connect own plugin; check start_review with five fixed and four automatic modes plus Persistent, submit/resume, final_review, reference check and workspace tools (including `workspace_update`, `workspace_preview`, `workspace_publish`, `workspace_deploy_status` and `workspace_rollback`). Verify the start tool schema includes the required lane and start_key fields.
- [ ] Try Medium (2/2), High (3/3), Extra High (4/4), PRO (5/5), Ultra (7/7) and Auto. Try Persistent with unfinished work, blocker recovery and a closing check that reopens work. Inspect the returned workflow. Test one research lead and one coding plan/build/test review. Confirm that no explicit depth requests Auto, and that a connected native Dot worker can start its own PRO run without a picker selection. Match the returned worker run ID to the dashboard; a parent run alone does not count.
- [ ] Simulate an intentionally interrupted review, resume in the original chat, recover a final assignment once, and test overlapping separate chats. Verify no duplicated check-ins or cross-run progression.
- [ ] Watch an Ultra run change passes. Confirm timers freeze, a reload restores the latest run, and the next run replaces it. Check Medium has no measured duration. Verify usage, history filters, older timelines and recovery.
- [ ] Use only synthetic project data: create/save/read, revision conflict, draft restore, ZIP export, and recover before removal; no sensitive files. Check public reference lookup and its error handling.
- [ ] Check the workspace registry: create a described project, edit its description, navigate nested folders, import/export a large UTF-8 file, and verify existing files survive the migration.
- [ ] Install/mention the same owned plugin on phone and desktop in supported ChatGPT/Codex surfaces. Confirm actual fresh conversations see the current tool schema and stage progression; record any model/client refusal, omission, or approval requirements.
- [ ] Sign out/verify private access gate; another signed-in account must not be able to view or use the instance. Do not share its private plugin or credentials.

- [ ] Test a private runnable HTML app: exact preview revision, script interaction in sandbox, live link, rollback, and denial of another owner or a cross-origin app API call.

Only after these checks, the maintainer's approval, and license clearance should the source be labeled a stable production release. Local tests cannot certify agent adherence, full client availability or output quality.
