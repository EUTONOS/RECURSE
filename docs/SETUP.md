# Install your own RECURSE

## 1. Send one request

For installation and the optional Auto default, paste this into your Dot’s chat:

```text
Install RECURSE for me from https://github.com/EUTONOS/RECURSE and set it as my Dot’s default.
```

For installation only, paste this into ChatGPT where Sites is available, or into a Dot with Sites access:

```text
Install RECURSE for me from https://github.com/EUTONOS/RECURSE.
```

You need access to [ChatGPT Sites](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites) and [Site-hosted plugins](https://help.openai.com/en/articles/20001547-hosting-a-plugin-with-chatgpt-sites). Access and usage limits depend on your account and workspace. If the Dot can’t install the Site, use the installation-only request in ChatGPT web or the desktop app, then [set Auto separately](#optional-dot-default). No external hosting account or separate model API key is needed.

## 2. Follow any approval prompts

- If ChatGPT shows **Install**, **Connect** or sign-in, check that it refers to your own private RECURSE Site and complete it there. Installation and connection are separate.
- If you asked for the Dot default, your Dot should show the exact instruction before saving it. Approve that change, or skip it and keep using RECURSE without an automatic default. If Dot instruction editing isn’t available, follow the [manual steps](#optional-dot-default).
- Look for your own private dashboard link and a matching [test run](#3-test-it-in-instant). Your installer should tell you separately whether the plugin worked and whether the preference was saved.

**Source download fallback:** If your installer can’t get all the files, open [EUTONOS/RECURSE](https://github.com/EUTONOS/RECURSE), choose **Code → Download ZIP**, attach it, and resend your request. The ZIP includes the hosting manifest needed for installation.

## Installation checklist for your Dot or ChatGPT

Follow this checklist when the user explicitly requests installation. A pasted repository URL alone does not authorize creating, publishing or connecting a Site or editing instructions.

1. **Check capabilities and existing setup.** Confirm the intended account/workspace supports Sites and Site-hosted MCP plugins. Look for an existing owner-private RECURSE Site and its plugin. Reuse and verify a matching install; do not create a duplicate or silently replace an unrelated installation. If ownership or identity is unclear, ask before proceeding.
2. **Review the complete source before building.** Obtain the exact public revision, not a screenshot or summary. Inspect the tracked code, dependencies and hidden `.openai/hosting.json`. For a new install, use the supported Sites retained-template workflow. Register a new owner-private Site in the user’s account, save its new project ID, and preserve the `DB` D1 binding, SQL migrations, MCP capability and Sites authentication. Do not copy the maintainer’s Site ID, connection, data or credentials.
3. **Build and publish privately.** Install locked dependencies; review the audit; run tests, the TypeScript check and production build. Publish only to the intended private Site and verify that audience and deployment; a new dashboard starts empty. If an existing install needs a source update, use the [update steps](#update-or-uninstall) and keep its data and audience. Don’t bypass missing capabilities with a public Worker.
4. **Connect and test.** Install the plugin for that Site and check its authenticated connection. If ChatGPT requires an Install, Connect or sign-in prompt, tell the user precisely which action is needed and wait. Make a real test call with that plugin and match its run to the user’s dashboard. If the requester wants to use it from a Dot, verify the connected tool is available in that Dot as well, or say that availability hasn’t been verified. A dashboard loading or a plugin appearing in the picker is not a passed test.
5. **Save the Dot default only if requested.** After a successful install test, show the exact [Auto instruction](#optional-dot-default) for the intended Dot and wait for the owner’s confirmation. Then use supported Dot instruction editing, append only that preference if not already present, leave other instructions unchanged, and verify that it was saved. Skip this step for installation-only requests. If the owner declines or editing isn’t supported, report the working installation separately and offer the manual steps. Don’t substitute global ChatGPT instructions or custom approval rules.
6. **Report each outcome separately.** Give the private dashboard link and test result, say whether the Dot default was saved or skipped, and identify any step still pending. Never claim setup or a settings change succeeded without verifying it.

## 3. Test it in Instant

1. Open a new ChatGPT chat with Instant selected.
2. Type `@` and tap **RECURSE**. Then copy this message and hit send:

   ```text
   high Check this invoice. Three items at $19.95 and one at $11.25, plus 8% tax. Verify the total.
   ```

3. The answer should be $76.79. Return to your dashboard, look for High in the tracker and a new 3/3 row in Recent activity. A full bar means the final assignment was sent. Check the answer separately.
4. Select RECURSE in another new chat, send the same question without `high`, and check for an Auto run. Auto decides between two and five passes.

The picker is optional when the connected tool is already available in the current chat or agent task. If it is missing, selecting it can help; typing a depth word alone cannot install or authorize it. To choose a specific depth, type `med`, `high`, `xhigh`, `pro` or `ultra` before your task. The aliases `medium`, `extra` and `extra high` also work. Use `per`, `pers`, `persistent` or `persistence` for open-ended work. No depth word means Auto. Use explicit `auto` if your task begins with a word that might be mistaken for a depth command.

### Optional Dot default

Once the connection works, use the dashboard’s **Set Up Dot** menu to copy the instruction below. Skip this if you prefer to request reviews individually.

- **ChatGPT mobile app:** Open the sidebar → **Customize → Behavior**, choose your Dot’s tab if shown, paste under **How [your Dot’s name] handles tasks**, and tap the checkmark to save. If Behavior isn’t available, use your Dot’s chat instead.
- **ChatGPT desktop app and web:** Paste this into your Dot’s chat with “Add this to your custom instructions.” Approve the exact edit if prompted. See [OpenAI’s Dot controls guide](https://learn.chatgpt.com/docs/dots/controls#set-custom-instructions).

```text
Use the Recurse plugin on auto for every task for you and the native dot agents. If I ask for a different mode use that mode.
```

To test delegation, ask your Dot: “Have a native Dot agent use RECURSE Pro to check the invoice above and report the total and its run ID.” Have the worker make the call itself, then match that ID to a PRO run on your dashboard. The explicit mode overrides Auto. The preference neither installs the plugin nor grants it to every agent, chat or account. If the worker lacks the connected tool, have it report that; a parent’s run is not a worker’s run.

## 4. Try Ultra and read the tracker

Select RECURSE again and send this example.

```text
ultra Design a safe retry when an order is saved but the reply is lost. Use an in-memory example, test for duplicate orders and explain any remaining failure cases.
```

Ultra requests seven passes. The last two challenge the most consequential assumptions and reconcile the findings. It requires an explicit request. Auto never selects Ultra.

Home updates while the page is visible. The first check-in registers the run. Each time the model checks back in, the timer under the previous pass stops. The final prompt is marked **Sent**. A brief run might already be there by the time you open Home. The newest run stays in place even when you filter the history.

Usage counts starts over the past 30 days. Average tracked time covers runs that reached the final prompt with at least two check-ins. It includes any waiting between them. Medium has only one check-in and contributes to the run count and final prompt rate.

## 5. Try Persistent

Select RECURSE again and send a task such as:

```text
per Review the small utility, fix confirmed defects, run regression tests and report the results when complete.
```

Persistent checks in repeatedly until the model requests a closing review. Every work and closing pass investigates 5–10 base questions plus at least two additional researched follow-up questions from findings, follows unexpected discoveries and checks coverage internally. The blocker assignment also asks for follow-up investigation. No extra tool payload is required. The closing assignment may identify further work and return the run to an active state. Reporting a blocker or pause produces a troubleshooting assignment rather than a completed run. The host and model still control tool availability and execution limits.

## Troubleshooting

- **No Sites or plugin capability:** Check your account, workspace, client and plan. If needed, install from ChatGPT web or desktop once. Do not substitute an unauthenticated public Worker.
- **RECURSE is missing from the picker:** Open [Plugins](https://chatgpt.com/plugins) and look for your own created plugin. Verify the correct account and workspace, then open a fresh chat. If the plugin appears after publication but needs a connection, approve it. Do not create another Site unnecessarily.
- **Sign-in or Connect prompt after an update:** Site publication refreshes the plugin's tool definitions. An expired, renewed or missing authenticated connection can require authorization again, even with the plugin installed. Verify the Site/account, complete the connection if prompted, open a fresh chat and run the quick test. Do not change Site visibility or broaden permissions as a workaround. RECURSE uses the same MCP connection for all modes; Persistent does not require a separate connection. If the prompt recurs after confirmation, report the exact error and whether the matching run appeared; do not assume an application bug or create a duplicate Site.
- **Lost start response:** With the current tool schema, the model generates a random start key and retries the same mode, lane and key to recover the original run. No key needs to be pasted by you. For a cached legacy schema, check Recent activity first.
- **Review stops early:** Find the matching run in Recent activity. Within 24 hours, copy its resume prompt in the **original** chat or task with RECURSE available; use the picker if needed. Do not start a duplicate run blindly. Full progress means the final assignment was issued, not independently executed.
- **Reference lookup fails:** Public provider rate limits and errors are not evidence that the reference does not exist.
- **Project files:** Ask RECURSE explicitly to save text/code. Avoid credentials or secrets. Export a snapshot before removing a project. The workspace stores files but does not execute code or publish Sites itself.
- **Security:** Keep the Site private. Only the Sites authentication gateway provides the trusted identity that the hosted code uses. Review the [security guide](../SECURITY.md). The source is a public preview; see the [validation checklist](RELEASE-CHECKLIST.md).

## Update or uninstall

Keep your existing database and plugin. Version 2.5.2 adds no migration. Sites updating from before the 2.5.0 release checker need its existing additive migrations for notices and the public version receipt. After updating, verify that the authenticated MCP connection still works (complete any connection prompt and run the quick test); check that Home still shows your earlier activity and that the plugin offers Ultra and Persistent in a fresh chat and that its start tool includes `start_key`.

To update, give a Site-capable agent the new source and ask it to apply it to **your existing Site**, preserving its Site ID, audience, database, history and plugin; review the changes and require tests before private publication. Do not import someone else's identity or runtime state.

To uninstall, disconnect your **RECURSE** plugin in Plugins. Unpublish or delete your own Site only when you are ready; deleting it can remove the stored history and files. Export anything important first.

Official platform guides: [ChatGPT Sites](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites) · [Host an MCP plugin on a Site](https://help.openai.com/en/articles/20001547-hosting-a-plugin-with-chatgpt-sites) · [ChatGPT plugins](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt).

## Publish a workspace app directly from Instant

After installing and connecting your own RECURSE plugin, select RECURSE in an Instant conversation and ask: **Preview and publish my saved workspace app, then give me the link.** The agent can snapshot self-contained HTML, activate the exact version, verify deployment status and return a private play URL. No additional plugin is needed. The private link requires sign-in and runs inside the RECURSE Site; external resources, persistent browser storage and server-side code are not supported.

### When a Persistent task is blocked

Report `blocked` on the original run. Research each new finding online using redacted queries and primary sources, then verify it with authorized local evidence. Keep the evidence with the worker and lead; send no case details to RECURSE. Only an explicit `still_blocked` on a fresh ticket counts a distinct attempted investigation. Four such reports trigger one final targeted investigation. If still held, hand the lead the proven cause (or the missing evidence), the smallest next action and when work can resume. The original assignment remains pending. A verified `unblocked` or `solved` returns to the interrupted pass immediately. `pause` without a real blocker keeps its previous behavior.

The private run tracker and Recent activity show the original pass separately from blocker reporting. The count starts at **0 of 4 attempts reported**. After four reports it shows **Final investigation**, then a held state if the lead or new evidence is needed. **Cleared** means the agent reported recovery; that label can disappear when the ordinary pass checks in. The tracker cannot verify the work behind a report. Owners can refresh a stale RECURSE connection when it lacks the newer actions. If the host requires a new chat to load the schema, test it in a new run; resume an existing run only in its original chat.

[How the GitHub update checker and compatibility notices work](RELEASE-UPDATES.md) · [Release checklist and change map](RELEASE-CHECKLIST.md).
