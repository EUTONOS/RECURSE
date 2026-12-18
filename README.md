# RECURSE by EUTONOS

**Make ChatGPT Instant think!**

RECURSE is a ChatGPT plugin that asks the agent to work in multiple purposeful passes, not stop at its first attempt. It can follow new research leads, challenge a plan, review and test code, and reconcile the findings before answering.

You create your own private RECURSE dashboard and plugin using ChatGPT Sites. Your review history and project files belong to your instance; the developer's Site and plugin are not shared.

## Install RECURSE

> Public source preview: use private ChatGPT Sites only. Testing every account and client remains pending. See the [release checklist](docs/RELEASE-CHECKLIST.md).

1. Open a ChatGPT chat with access to **Sites** (an Extra High model is recommended for installation).
2. Copy this prompt into the chat and send it:

   ```text
   Install RECURSE for me from https://github.com/EUTONOS/RECURSE. Read the README and docs/SETUP.md and follow the installation instructions. Review the actual source, create a new private ChatGPT Site under my account with its own database and RECURSE plugin, run the checks, publish privately, and give me the dashboard link. Do not use anyone else's Site or credentials. Tell me only the steps I need to complete myself.
   ```

3. Open the dashboard link when your agent says it is ready. Connect your newly created RECURSE plugin if prompted. Open **Setup** from the dashboard menu and follow the quick test.

If the agent cannot retrieve the complete repository, use **Code → Download ZIP**, attach the ZIP to the chat and send the same installation prompt. Use ChatGPT web or desktop if your phone's app lacks Site creation or plugin setup. See the [step-by-step setup guide](docs/SETUP.md).

You need an eligible ChatGPT account with Site hosting and Site-hosted MCP plugins. Installation and hosting are subject to plan and usage limits. No separate model API key, custom instruction or skill is required.

## How to use RECURSE

1. In a ChatGPT message, type `@` and tap **RECURSE** in the plugin picker.
2. Type your prompt and hit send. If you want a specific review depth, type its word before your prompt. Otherwise, RECURSE chooses Auto.
3. Open your dashboard to see the review's progress.

| Type after selecting the plugin | Mode | Passes |
|---|---|---:|
| Your prompt alone, or `auto` followed by your prompt | Auto | 2–5 |
| `med` or `medium` | Medium | 2 |
| `high` | High | 3 |
| `xhigh`, `extra` or `extra high` | Extra High | 4 |
| `pro` | PRO | 5 |

For example, select the plugin, then send:

```text
pro Review this code for bugs, then fix and test them.
```

This requests five passes. The agent chooses a workflow for your task and follows the additional assignments from RECURSE. You do not need to type an ampersand or add custom instructions. Select the plugin for each message you want reviewed; normal messages do not activate it. Use `auto` before your prompt if the first word would otherwise look like a depth command.

## Dashboard

<p align="center">
  <img src="docs/images/dashboard-activity.webp" alt="RECURSE mobile dashboard with progress for Auto Extra High, High, PRO and Auto Medium reviews" width="320">
  <img src="docs/images/dashboard-modes.webp" alt="Expanded How to use RECURSE module showing every depth and pass count" width="320">
</p>

The screenshots show actual recent activity and the expanded mode guide. A full bar indicates that the final assignment was sent. The screenshots do not show a private Site URL or recovery identifiers.

## What it gives the agent

- **Research:** Follow leads, check primary sources and independent corroboration, investigate discrepancies and alternatives.
- **Coding and debugging:** Inspect the requirements, plan, implement changes when requested, test and review.
- **Planning, review and general work:** Challenge assumptions, examine alternatives and failure scenarios, refine and reconcile.
- **Reference checker:** Optional public DOI, PubMed and GitHub metadata checks, not a replacement for web search.
- **Private workspace:** Explicitly request that the agent create, read or save text/code projects between chats. Edit and export files as a ZIP from the dashboard; you can publish them with a Site-capable agent.
- **Dashboard:** Ten most recent runs, stage counts, diagnostics, and recovery prompts. If a review is interrupted, open its activity entry and copy the resume prompt into its original chat within 24 hours.

## What a full progress bar means

A pass is a stage of work, not a separate thinking model. For example, 5/5 means RECURSE **sent** the final assignment. It does not verify the model's final work or hidden reasoning. RECURSE cannot force tool calls, change ChatGPT's internal reasoning limit, guarantee accuracy, or alter usage allowances. It relies on the selected model following the assignments with the tools available in that chat.

Review calls store depth, workflow, identifiers, timestamps and diagnostics—not the prompt or research notes. Optional workspace files are stored only when requested. See [security and privacy](SECURITY.md).

## Public preview

This source preview is version **2.2.3**, based on the tested private 2.2.2 RECURSE deployment with a refreshed, audited dependency stack. The code is licensed under [MIT](LICENSE), with upstream notices retained. A full npm audit on December 17, 2026 reported zero known advisories in the updated lockfile; that is not a security guarantee. Fresh-account installation across clients still requires validation. Create your own private Site; do not expose the Worker directly or run its local development server on a network.

[Setup and troubleshooting](docs/SETUP.md) · [Development](docs/DEVELOPMENT.md) · [Release notes](docs/RELEASE-NOTES.md) · [Release checklist](docs/RELEASE-CHECKLIST.md)
