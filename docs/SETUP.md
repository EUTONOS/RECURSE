# Install your own RECURSE

You need a ChatGPT account with access to **ChatGPT Sites** and Site-hosted MCP plugin creation. The installer creates your own private Site, database and plugin from the public RECURSE source. It never needs the maintainer's personal Site or credentials.

## 1. Ask ChatGPT to install it

On your phone or computer, open a new ChatGPT chat with Sites access. An Extra High model is recommended for the installation. Copy and send this prompt:

```text
Install RECURSE for me from https://github.com/EUTONOS/RECURSE.

Read the README and docs/SETUP.md. Obtain the complete source from the repository, not screenshots or a summary. Inspect the code, manifest and dependencies. Create a NEW owner-private ChatGPT Site called RECURSE using the supported Sites retained-template workflow. Register a fresh Site and persist its new project ID; preserve the D1 binding DB, SQL migrations, MCP capability and Sites authentication. Do not use another person's Site, identity, database, URLs or credentials.

Install the locked dependencies, review the dependency audit, run the automated tests, TypeScript check and build, and review the result. Publish privately only. Verify deployment, owner-only access, the empty initial dashboard and MCP connection. Install RECURSE and verify the authenticated connection to my own Site's MCP server separately. If ChatGPT asks me to sign in, connect or approve that connection, stop and identify the exact action I need to take; then continue once authorized. Do not treat a listed plugin or successful Site deployment alone as proof that MCP invocation works. Run the quick test and verify its corresponding dashboard entry. Give me my private dashboard link and direct me to the quick test in docs/SETUP.md. Do not claim a step worked unless it did.
```

**If the agent cannot retrieve the source:** Open [EUTONOS/RECURSE](https://github.com/EUTONOS/RECURSE), select **Code → Download ZIP**, attach the ZIP from Downloads/Files and send the same prompt. On desktop you can also extract the source to an empty folder and select that folder in a Site-capable Codex workspace. The source must include the hidden `.openai/hosting.json` manifest. A prompt alone does not replace the actual source.

If the native mobile app does not offer Site authoring or connection, try ChatGPT web in Safari or Chrome, or use a computer for this one-time setup. Creating and hosting Sites is subject to your plan and usage limits; plugin availability depends on the account, model and client. No external hosting account or separately billed model API is needed for the supported Sites setup.

## 2. Follow the dashboard

Open the private link your agent gives you. Owner publication with MCP enabled normally provisions the plugin, but **installation and connection are distinct**:

1. In [ChatGPT Plugins](https://chatgpt.com/plugins), find your own **RECURSE** plugin (Personal → Created by you, where available) and install it if needed.
2. Connect it to your private Site's MCP server. If ChatGPT shows a sign-in or authorization prompt, verify the service belongs to your own Site and complete the prompt. The connection may be automatic; no separate server account or model API key is needed.
3. Select RECURSE in a new chat and run the quick test below. Check that your own dashboard receives the matching run. If a connection is denied, stop and ask the user to authorize it rather than retrying blindly.

Do not connect to the maintainer's plugin or Site. Seeing RECURSE in the picker, opening the dashboard, or granting a plugin general permission does not by itself verify an authenticated MCP invocation.

No custom instructions or separate skill are needed. The dashboard’s **Set Up Dot** menu is only for the optional Dot default; the installation quick test is below.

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

Once the connection works, you can put the following in your Dot’s custom instructions. Skip this if you prefer to request reviews individually.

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

Persistent checks in repeatedly until the model requests a closing review. Every work and closing pass investigates 3–10 questions plus at least two follow-up questions from findings, follows unexpected discoveries and checks coverage internally. The blocker assignment also asks for follow-up investigation. No extra tool payload is required. The closing assignment may identify further work and return the run to an active state. Reporting a blocker or pause produces a troubleshooting assignment rather than a completed run. The host and model still control tool availability and execution limits.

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

For version 2.4.4, keep your existing database and plugin. No new migration is required when updating from 2.2.3. After updating, verify that the authenticated MCP connection still works (complete any connection prompt and run the quick test); check that Home still shows your earlier activity and that the plugin offers Ultra and Persistent in a fresh chat and that its start tool includes `start_key`.

To update, give a Site-capable agent the new source and ask it to apply it to **your existing Site**, preserving its Site ID, audience, database, history and plugin; review the changes and require tests before private publication. Do not import someone else's identity or runtime state.

To uninstall, disconnect your **RECURSE** plugin in Plugins. Unpublish or delete your own Site only when you are ready; deleting it can remove the stored history and files. Export anything important first.

Official platform guides: [ChatGPT Sites](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites) · [Host an MCP plugin on a Site](https://help.openai.com/en/articles/20001547-hosting-a-plugin-with-chatgpt-sites) · [ChatGPT plugins](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt).

## Publish a workspace app directly from Instant

After installing and connecting your own RECURSE plugin, select RECURSE in an Instant conversation and ask: **Preview and publish my saved workspace app, then give me the link.** The agent can snapshot self-contained HTML, activate the exact version, verify deployment status and return a private play URL. No additional plugin is needed. The private link requires sign-in and runs inside the RECURSE Site; external resources, persistent browser storage and server-side code are not supported.
