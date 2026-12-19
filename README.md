# RECURSE by EUTONOS

**Make ChatGPT Instant think!**

RECURSE asks ChatGPT to work in passes. Each pass builds on the last one. The model can follow a new lead, challenge an assumption, test a change or revise its answer. The dashboard shows when it checks back in.

You create your own private dashboard and plugin with ChatGPT Sites. Your review history and project files stay in your instance.

## Install RECURSE

> **2.4.7 public source preview** · Use a private ChatGPT Site. Fresh-account testing is still pending. See the [release checklist](docs/RELEASE-CHECKLIST.md).

1. Open a ChatGPT chat with access to **Sites** (an Extra High model is recommended for installation).
2. Copy this prompt into the chat and send it.

   ```text
   Install RECURSE for me from https://github.com/EUTONOS/RECURSE. Read the README and docs/SETUP.md and follow the installation instructions. Review the actual source, create a new private ChatGPT Site under my account with its own database and RECURSE plugin, run the checks, publish privately, and give me the dashboard link. Do not use anyone else's Site or credentials. Verify installation AND the authenticated server connection with a real test invocation; if a connection or sign-in prompt appears, tell me what to approve and wait for me. Do not report setup complete until the test appears on my dashboard. Tell me only the steps I need to complete myself.
   ```

3. Open the dashboard link when your agent says it is ready. Installing or seeing RECURSE in the picker is not enough: connect the plugin to the MCP server on your own private Site. If ChatGPT asks to sign in, connect or authorize the service, complete that flow using your own account. Follow the [quick test](docs/SETUP.md#3-test-it-in-instant). For the optional Dot default, use **Set Up Dot** in the dashboard menu.

If the agent cannot retrieve the complete repository, use **Code → Download ZIP**, attach the ZIP to the chat and send the same installation prompt. Use ChatGPT web or desktop if your phone's app lacks Site creation or plugin setup. See the [step-by-step setup guide](docs/SETUP.md).

You need an eligible ChatGPT account with Site hosting and Site-hosted MCP plugins. Installation and hosting are subject to plan and usage limits. No separate model API key, custom instruction or skill is required.

**Why a connection prompt can appear:** The installed plugin is the tool definition; the authenticated connection allows ChatGPT to invoke the private Site's MCP server at `/mcp`. Sites may connect it automatically, but first use or a renewed/expired session can require authorization. Republishing refreshes tool definitions; a new approval prompt after an update does not, by itself, mean that RECURSE added new permissions or that Persistent needs special access. Do not make your Site public or paste credentials to bypass this step.

## How to use RECURSE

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

**Pro** · `pro` · **5 passes.** Investigate what’s still uncertain and check the evidence before answering.

**Ultra** · `ultra` · **7 passes.** Test the claims the answer depends on and revise anything that doesn’t hold up.

**Persistent** · `pers`, `per`, `persistent`, or `persistence` · **No fixed pass count.** Keep working and checking for gaps until the task is done or the run stops.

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

Ask for a RECURSE review with `per` before the task. Persistent repeats a work and verification loop, with no preset pass count. Each pending check asks the model to continue with `submit_review` if the goal is unfinished, or request `final_review` once the entire goal is complete. Every Persistent pass, including closing, investigates its 3–10 questions plus at least two follow-up questions based on findings, follows unexpected discoveries and tests predictions against evidence. The model maintains an internal coverage checklist and challenges its least-tested requirements. The closing assignment can reopen work if it uncovers a gap. A reported blocker or pause returns a troubleshooting assignment on the same pass rather than ending the run.

The model must still follow the instructions and call the tool. Host limits, interruptions and user cancellation can end the conversation. The tracker shows check-ins, not proof of actual work completion.

## Dashboard

![Illustration of an Ultra coding run at pass four with three previous check-ins, a running timer and example 30-day usage](docs/images/run-tracker.svg)

The newest run stays at the top of Home until the next one starts. Each timer stops at the next check-in. **Start** marks the end of pass 1. **Sent** marks delivery of the final assignment. Medium sends its final assignment immediately, so it has no measured interval.

The usage strip covers runs started in the **last 30 days**. It shows the number of runs, most-used depth, average tracked time and percentage reaching the final prompt. The average includes runs that reached the final prompt with at least two check-ins. Open an older run in Recent activity to see its timeline and diagnostics.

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

Version **2.4.7** is a public source preview under the [MIT license](LICENSE) with upstream notices retained. Existing installations can [update their own Site](docs/SETUP.md#update-or-uninstall) without changing the database schema. Fresh-account setup across clients still needs validation. Keep the Site private and the local development server on loopback.

[Setup and troubleshooting](docs/SETUP.md) · [Development](docs/DEVELOPMENT.md) · [Release notes](docs/RELEASE-NOTES.md) · [Release checklist](docs/RELEASE-CHECKLIST.md)
