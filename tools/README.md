# RECURSE Tools — candidate for Sites deployment

These source files implement three focused capabilities without external model calls, arbitrary code execution, or a new backend.

1. **lab_analyze_flow** — bounded state-machine reachability, unsafe/dead-end states, missing requirements, ambiguous transitions and reproducible transition-test templates. It tests the *supplied model*, not the application's actual implementation.
2. **lab_compare_text** — bounded exact line comparison, line locations and changes. Not a build, semantic code review or screenshot comparison.
3. **studio_open** — interactive MCP App for a user-selected direction and feedback. Pressing **Done & submit** writes a revision-checked document to the existing private workspace at `tools/studio.json`, then asks the host to send another chat message. It never holds a model turn open while the user edits. If message sending is unsupported, the confirmed file remains saved and the user sees an explanatory message.

The on-Site **/tools** page exposes the deterministic checks with practical examples. The embedded Studio surface is launched through the MCP tool, not directly from this page.

## Why this shortlist

- All computations run with bounded CPU and memory in the existing Worker.
- Every result is independently inspectable; no result pretends to verify the actual runtime.
- Uses the existing owner-only workspace and optimistic revision checks; no new database schema or account required.
- Keeps RECURSE review modes and check-ins unchanged. No per-pass reporting requirement.
- Does not duplicate GitHub, remote terminals, code execution or browser automation.

## Integration and security

- Studio UI is an inline `ui://recurse/studio` resource with MCP Apps `tools/call` and `ui/message` bridge.
- No third-party scripts. User data is inserted using `textContent`, not `innerHTML`.
- Server only trusts the authenticated owner's identity from the Site gateway and validates path, project, request size and exact revision.
- The UI saves only on explicit Done; a stale revision must reload, not overwrite another session.
- Model-to-model handoffs and persistent background processes are **not** provided.

## Validation still needed

Local standalone checks for Lab algorithms and Studio UI syntax are available in `tests/lab.test.mjs` and `tests/studio-ui.test.mjs`. The main MCP test suite is extended in `tests/reviews.test.mjs`.

Before publishing: run `npm test`, `npm run typecheck`, `npm run build` and a private Site deployment smoke test for `tools/list`, `resources/read`, Studio Done/save, revision conflicts and mobile ChatGPT support. The public source commit alone does not update the private Site or register new tool schemas in active chats.

Sources: [OpenAI MCP UI quickstart](https://developers.openai.com/plugins/build/app-quickstart), [OpenAI MCP UI guide](https://developers.openai.com/plugins/build/chatgpt-ui), [MCP Apps specification](https://modelcontextprotocol.io/extensions/apps/overview).
