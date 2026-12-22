# Security and privacy

## Supported production deployment

RECURSE's Worker trusts the authenticated, Site-scoped user identity injected by the **ChatGPT Sites dispatch gateway**. It uses this identity to scope review and project records. The Site must remain privately published and each adopter must own their own Site, database and plugin. Do not expose the Worker directly on a public Cloudflare Workers URL or an arbitrary public server. A standalone public deployment would require a separately designed and independently validated authentication layer; setting an identity header yourself is not authentication.

Local development is intended only on loopback with fake/sample data. Simulated local identity is not production authentication. Do not bind that preview to public networking.

## Data

The pass tracker stores run identifiers, owner-scoped identity, workflow, pass count, status, timing and diagnostics. Optional pass evidence is a short, agent-reported summary (or an explicit no-change marker), visible only in the signed-in owner’s dashboard. Do not include task transcripts, private details, credentials, model reasoning or source excerpts. Absence of a note does not establish absence of a finding. Activity shows up to ten recent runs, and old review rows are purged when a new run starts; do not assume data is continuously deleted after 30 days. Recovery expires after 24 hours. Optional workspace stores explicitly requested text files and their revisions; delete or export these deliberately. Local opt-in tab-session recovery can contain a draft and is not guaranteed to survive closing the tab.

Reference lookups send requested public identifiers to Crossref, NCBI/PubMed or GitHub; provider metadata is untrusted data, not instructions. No arbitrary URL fetching is offered. Lookups are bounded per request but do not constitute a shared/global rate limiter. Do not rely on a public shared-IP quota, and do not use the private tool as a public service.

Never submit passwords, tokens, private keys, or other secrets. Credential filename checks are only a basic safeguard, not content inspection. Exported files may execute scripts or contain untrusted content; inspect before running. The text preview is restricted and sandboxed, not a general-purpose hosting environment.

## Report a vulnerability

Contact the repository maintainer privately before publicly disclosing specific exploitable details. Include a minimal synthetic reproduction, version, expected/actual behavior and affected endpoint. Do not include actual account identifiers, tickets, logs with personal data, credentials, or another person's stored files.

## Release boundaries

Public source releases must not contain the maintainer's hosted project ID, plugin ID, deployment URL, runtime credentials, personal data, Git history, local storage databases, or generated caches. Export a fresh sanitized tree and review it before any GitHub push. Do not mirror the private Site source repository.

## Private runnable project hosting

A preview snapshots a saved HTML revision. Publishing changes only the project's active snapshot; both preview and live routes require the owner identity. The player is separate from the dashboard DOM and uses an iframe sandbox plus an HTTP CSP sandbox with scripts enabled but same-origin access, forms, popups, network APIs, external resources and workers disabled. A project is still untrusted browser code: do not run hostile code, and do not assume an opaque frame prevents all browser navigation or resource abuse. Never embed credentials. The published link is private, not a public deployment or a separate ChatGPT Site. Inspect the exact preview before promoting it; changing workspace files does not update the live version automatically.
