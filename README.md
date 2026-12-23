# RECURSE by EUTONOS

## Install RECURSE

Paste this into your Dot’s chat:

```text
Install RECURSE for me from https://github.com/EUTONOS/RECURSE and set it as my Dot’s default.
```

Your Dot can set up your private dashboard and plugin when it has the right Sites tools. Complete any **Install** or **Connect** prompt ChatGPT shows, then approve the exact Auto instruction your Dot proposes. A GitHub link on its own is not an install or settings request.

**Without a Dot, or without the default:** Paste this into a ChatGPT chat with Sites access:

```text
Install RECURSE for me from https://github.com/EUTONOS/RECURSE.
```

If your Dot can’t create the Site, use that second request in ChatGPT web or the desktop app. Once the plugin works, you can [set Auto in your Dot separately](docs/SETUP.md#optional-dot-default). You’ll need an account or workspace with **ChatGPT Sites** and Site-hosted plugins.

**How you know it worked:** Your installer gives you your private dashboard link and a matching test run. It reports separately whether your Dot’s default was saved. See the [setup and troubleshooting guide](docs/SETUP.md).

> **2.5.4 public source preview.** First-time setup on a fresh account is not yet verified. [Release checklist and change map](docs/RELEASE-CHECKLIST.md).

RECURSE asks ChatGPT to work in passes. The dashboard shows when it checks back in. Your dashboard, review history and workspaces stay in your private instance.

## How to use RECURSE

**First-pass search.** When more evidence could change the approach or verification, RECURSE asks the agent to search beyond its first lead, including relevant connected sources it is authorized to use. Straightforward, self-contained work can proceed directly; this adds no pass or required tool call.

**Pass evidence.** In the private tracker, expand **Pass evidence** for brief, agent-reported findings, corrections, or uncertainty resolved. An explicit `none` means no material change; a missing note means nothing was supplied. These are not proofs or reasoning transcripts. Pass counts are unchanged. Refresh a cached plugin connection if the evidence option is missing.

In a ChatGPT or Dot conversation, type `@` and select **RECURSE**. Then type your prompt and send it. To pick a mode, put its shortcut before your prompt.

- `@RECURSE [your prompt]` for Auto
- `@RECURSE med [your prompt]` for Medium
- `@RECURSE high [your prompt]` for High
- `@RECURSE xhigh [your prompt]` for Extra High
- `@RECURSE pro [your prompt]` for Pro
- `@RECURSE ultra [your prompt]` for Ultra
- `@RECURSE pers [your prompt]` for Persistent

**Try it:** `@RECURSE med Explain how a heat pump works.`

**Auto** · No shortcut needed. RECURSE chooses how many passes to use.

**Medium** · `med` or `medium` · **2 passes.** Answer the question, then give it a quick second look.

**High** · `high` · **3 passes.** Dig into follow-up questions and check the first answer.

**Extra High** · `xhigh`, `extra`, or `extra high` · **4 passes.** Compare more possibilities before settling on an answer.

**Pro** · `pro` · **5 passes, 5–10 questions per pass.** Investigate what’s still uncertain and check the evidence before answering.

**Ultra** · `ultra` · **7 passes, 6–15 questions per pass.** Test the claims the answer depends on and revise anything that doesn’t hold up.

**Persistent** · `pers`, `per`, `persistent`, or `persistence` · **No fixed pass count.** Each pass asks for **5–10 base questions plus at least two researched follow-ups**. Keep working and checking for gaps until the task is done or the run stops.

Need to pick up an interrupted run? Find its resume prompt in **Recent activity** and paste it into the original chat.

## Optional: make Auto your Dot default

A connected native Dot agent can use RECURSE without an @ mention. The picker remains a useful way to bring RECURSE into a direct conversation.

After [installing and connecting your own plugin](docs/SETUP.md), copy this into your Dot’s custom instructions if you want Auto on every task:

```text
Use the Recurse plugin on auto for every task for you and the native dot agents. If I ask for a different mode use that mode.
```

Ask for a different mode when needed, e.g. “Use RECURSE Pro for this review.” This is a preference for that Dot, not an installation step or a global ChatGPT setting. A native agent on a delegated task needs the connected tool in its own context; ask it to report the run and check the matching dashboard entry. [Test it on a delegated task](docs/SETUP.md#optional-dot-default).

## How the passes work

Each pass asks the model to investigate **every question it generates**. It chooses how deep to go, pursues relevant follow-ups and identifies any gaps it could not resolve. Several questions can share one experiment or source. A thought experiment helps the model predict what should happen when one assumption changes. It should check that prediction against evidence.

For example, a checkout service might retry a payment after a timeout. What if the first payment succeeded and only the reply was lost? A coding pass can use that scenario to design a regression test that checks for a duplicate charge.

| Coding depth | How the work is divided |
| --- | --- |
| Medium | Inspect the system, then compare options, implement and review together. |
| High | Inspect, choose and implement, then review separately. |
| Extra High | Give the design comparison its own pass before implementation and review. |
| PRO | Also test failures, recovery and regressions in a dedicated pass. |
| Ultra | Challenge the architecture, implement in steps, test recovery and review the whole user path. Pass 6 tries to disprove the two assumptions that matter most. Pass 7 revises the result and explains what held up, changed or remains untested. |

Research, debugging, planning, review and general tasks have their own assignments. Ultra can challenge research claims the same way it challenges design assumptions.

Every mode asks what could still fail after successful checks. The model is instructed to run a targeted additional check when feasible and authorized, investigate surprises and recheck affected conclusions.

## Persistent mode

Ask for a RECURSE review with `per` before the task. Persistent repeats a work and verification loop, with no preset pass count. Each pending check asks the model to continue with `submit_review` if the goal is unfinished, or request `final_review` once the entire goal is complete. Every Persistent pass, including closing, investigates 5–10 base questions plus at least two additional researched follow-up questions based on findings, follows unexpected discoveries and tests predictions against evidence. The model maintains an internal coverage checklist and challenges its least-tested requirements. The closing assignment can reopen work if it uncovers a gap. A blocker starts a separate troubleshooting sequence without advancing the original pass: four distinct researched attempts and one final investigation if unresolved. See [Persistent blockers](docs/SETUP.md#when-a-persistent-task-is-blocked). A pause by itself does not start that sequence.

The model must still follow the instructions and call the tool. Host limits, interruptions and user cancellation can end the conversation. The tracker shows check-ins, not proof of actual work completion.

## Dashboard

![Illustration of an Ultra coding run at pass four with three previous check-ins, a running timer and example 30-day usage](docs/images/run-tracker.svg)

The newest run stays at the top of Home until the next one starts. Each timer stops at the next check-in. **Start** marks the end of pass 1. **Sent** marks delivery of the final assignment. Medium sends its final assignment immediately, so it has no measured interval.

The usage strip covers runs started in the **last 30 days**. It shows the number of runs, most-used depth, average tracked time and percentage reaching the final prompt. The average includes runs that reached the final prompt with at least two check-ins. Open an older run in Recent activity to see its timeline and diagnostics. Persistent blocker reports are separate from ordinary passes. The tracker and history show reported attempts, final investigation, held, or cleared. These labels do not verify the agent’s evidence.

<details>
<summary>Earlier mobile screenshots from version 2.2.3</summary>

<p align="center">
  <img src="docs/images/dashboard-activity.webp" alt="RECURSE mobile dashboard with progress for Auto Extra High, High, PRO and Auto Medium reviews" width="320">
  <img src="docs/images/dashboard-modes.webp" alt="Earlier mode guide showing Medium through PRO" width="320">
</p>

These show the activity list and the expanded mode guide before Ultra and the live tracker.

</details>

## Other tools and workflows

- **Research** follows leads and checks the evidence against independent sources and competing explanations.
- **Debugging** compares possible causes, reproduces the issue and checks for regressions.
- **Planning, review and general work** examine alternatives and failure scenarios.
- The **reference checker** looks up public DOI, PubMed and GitHub metadata, including legacy DOIs with reserved characters. Use percent encoding for reserved characters in DOI resolver URLs.
- The **Workspaces** registry keeps one private folder per project, with searchable, editable project descriptions and nested file paths. Agents can supply a description when creating a workspace and update it through `workspace_update`. You can edit UTF-8 text files or export a ZIP from the dashboard. RECURSE imposes no project-count, file-count or file-byte quota; actual hosting, transport, browser and ZIP-format limits still apply. Existing projects and file revisions survive the additive registry migration. When you select RECURSE in Instant mode, explicitly ask it to preview and publish your saved app. It uses `workspace_preview`, `workspace_deploy_status`, `workspace_publish`, and `workspace_rollback` to manage immutable releases and return a private playable URL. Self-contained HTML only: inline CSS/JS and data assets; no external requests, server code, or persistent browser storage. This publishes within your RECURSE Site, not a different ChatGPT Site.
- **Recent activity** lists up to ten runs. To recover an interrupted run, use RECURSE in the original chat or task and send the resume prompt from its entry within 24 hours.

## What a full progress bar means

The model does the first pass before it calls `start_review`. New tool schemas include a model-generated, random start key so retrying a lost start response with the same arguments recovers the original run. Older cached schemas lack the key. Open a fresh chat to obtain the current schema. Each pending reply gives one assignment and asks the model to call `submit_review` with only a run ID and ticket. The model decides whether to call again. Fixed depths end with the final assignment. Persistent ends its tracked work with a closing assignment that can reopen the loop.

A full bar such as 7/7 confirms delivery of the final prompt. RECURSE cannot independently verify the work, force another call, change the underlying model or increase its usage allowance.

Review calls store depth, workflow, identifiers, timestamps and diagnostics. Prompts and research notes stay out of the review log. Optional workspace files are stored only when requested. See [security and privacy](SECURITY.md).

## Public preview

Version **2.5.2** is a public source preview under the [MIT license](LICENSE) with upstream notices retained. Existing installations can [update their own Site](docs/SETUP.md#update-or-uninstall). The dashboard update adds no migration; the release checker and notices introduced their own additive migrations in 2.5.0. Fresh-account setup across clients still needs validation. Keep the Site private and the local development server on loopback.

[Setup and troubleshooting](docs/SETUP.md) · [Development](docs/DEVELOPMENT.md) · [Release notes](docs/RELEASE-NOTES.md) · [Release checklist and change map](docs/RELEASE-CHECKLIST.md)

### When a Persistent task is blocked

Report `blocked` on the original run. Research each new finding online using redacted queries and primary sources, then verify it with authorized local evidence. Keep the evidence with the worker and lead; send no case details to RECURSE. Only an explicit `still_blocked` on a fresh ticket counts a distinct attempted investigation. Four such reports trigger one final targeted investigation. If still held, hand the lead the proven cause (or the missing evidence), the smallest next action and when work can resume. The original assignment remains pending. A verified `unblocked` or `solved` returns to the interrupted pass immediately. `pause` without a real blocker keeps its previous behavior.
