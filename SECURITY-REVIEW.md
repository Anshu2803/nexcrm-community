# NexCRM Community 1.4 security review

## Scope and judgment

**Base and HEAD** were both `6c00eaf842b7442a9f1d6caa6a0f2c460c8edc97` on `main`. The public `origin/main` reference was independently checked with `git ls-remote` and matched. There were zero branch-only commits. This review covers the working tree relative to that commit, including new files outside the tracked diff. A future commit or published artifact needs its own comparison.

**Pilot recommendation** is to keep external access off until the operator approves each destination, verifies account scopes and validates the release on the target operating system. The local review supports a controlled pilot. It does not certify an internet-facing deployment.

This is a defensive design and code review with regression tests. It follows the [Cloudflare article](https://blog.cloudflare.com/build-your-own-vulnerability-harness/) in describing the actor and boundary, separating evidence from assumptions, checking focused fixes and leaving merge decisions to a maintainer. See the [threat model](THREAT_MODEL.md) for policy and operating assumptions.

## Changes reviewed against main

| Area | Security impact | Evidence and disposition |
| --- | --- | --- |
| Agent, host API and new settings table | New outbound data paths and account credentials | `server.mjs` uses the authenticated POST path. `agent/host.mjs` scopes the report, limits the lifetime of a preview and rechecks the report before sending. Personal settings are stored separately from state. The supported backup paths omit them. |
| MCP and model adapters | Untrusted evidence and external destinations | `agent/mcp.mjs` fixes tools at the host, bounds responses and projects typed Google results. `agent/providers.mjs` restricts Ollama to installed local models and supplies no model tools. `ui/Agent.jsx` renders model output as text. Operators must review custom servers independently. |
| Offline edits | Stale changes after conflicting edits | `lib/offline.js` preserves changed fields, requires re-review of later changes to the same record and verifies the reviewed version. Legacy queued forms can still contain whole records. See `tests/offline.test.mjs`. |
| Download page and demonstration | Public distribution boundary | `build-site.mjs` allows only the static site, canvas script, demo, icon and guide. `verify-site.mjs` checks that set and the hosting connection policy. Browser tests exercise the demo without a company API. |
| Dependencies and delivery | SDK packaged for private host, new bundler and packaging rules | `build-mcp.mjs` verifies runtime imports and includes component notices. Installer tests run on an extracted archive. The manual release workflow checks dependencies and requires platform jobs to succeed before its optional release step. |

## Findings in the working changes

**R1 · Medium · Fixed.** An employee who changed a model credential in a second session could still approve the first session's preview with the updated credentials. The approval boundary includes the user's selected provider account. Credential changes now invalidate pending reviews across that user's sessions, including disconnect and reconnect of the same connector. The regression test **a provider or connector change in another session requires a fresh review** initially received a successful response where a new review was required. It now confirms rejection, zero model calls and a successful newly approved request.

**R2 · Medium · Fixed.** A user could finish an old Google authorization after an administrator disabled and re-enabled external access. The company policy boundary should cancel pending consent. External policy and AI setting changes now invalidate authorization flows, outstanding reviews and previously started operations at their next check. The test **changing external access cancels outstanding Google authorizations** initially accepted a stale simulated grant. It now denies the grant before the token exchange. Already transmitted requests and grants at the issuer require separate handling.

**R3 · Privacy hardening · Applied.** Google search can return nested Gmail message summaries or JSON in a text result. The adapter now projects both representations onto the same limited fields before preview. Tests use fictional messages and Drive and Calendar responses and verify that body and recipient fields are omitted. User-entered text and snippets may still contain sensitive information.

## Existing operational risks

- **High impact if mishandled** — The Windows launcher is unsigned. The ZIP checksum supports comparison with a trusted value. It cannot establish publisher identity when obtained through the same untrusted channel. Use a controlled distribution channel and arrange code signing before broad rollout.
- **Medium** — Offline access can continue until lease expiry on a disconnected device. Use encrypted, managed devices. An administrator's server-side revocation cannot immediately remove a disconnected copy.
- **Medium** — File upload controls cover scope, size and extension. Scan files before opening and monitor storage. Backup files include password verifiers and business records. Keep them private.
- **Medium** — Model and connector operators receive submitted data under their own policies. A malicious service could mislabel a tool. Enforce destination and permission controls outside the app too. Limit costs at the provider.
- **Operational** — Shared directory fields, readable database metadata, full-workspace memory use, administrator recovery, third-party build inputs and availability remain deployment responsibilities. See the threat model for compensating controls.

## Lead chat update in 1.4.1

The host separates web research from private CRM reports. Tests exercise explicit search consent, an unrelated session, invalidation after a credential change, source filtering and follow-up without a fresh search. Simulated provider responses cover OpenRouter, OpenAI, Ollama and a compatible gateway. The browser workflow opens a source, confirms the prefilled lead form, saves it and continues the same chat. The local website preview has a separate loopback port and an explicit public file list. No real customer search or paid provider request was made.

## Local validation record for 1.4.0

Windows x64 with Node 24.24.0, using synthetic data and the locked dependencies.

| Check | Observed result |
| --- | --- |
| Change inventory | 26 modified paths and 16 new files, with zero committed paths ahead of main |
| Clean install and npm audit | Installed with lifecycle scripts disabled. npm reported zero known advisories for this lockfile at review time. |
| Build, integration and regression suite | 42 tests passed, 71 views and 23 forms rendered. The public output contained five allowed files. |
| Browser workflows | Four passed in Chrome and four in Edge, covering offline conflicts, the demo, agent approval with simulated Google consent and the interactive download page. |
| Upgrade rehearsal | Opened a synthetic encrypted 1.3.0 workspace under 1.4.0. Existing login and lead survived, local MCP found the lead and external access remained off. |

## Repeat the review

In a Git checkout with Node 24.14 or newer, use a trusted base reference. Fetch it through your normal review process. The default is local `main`. Set `NEX_REVIEW_BASE` to `origin/main` or a specific trusted commit for another comparison.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run security:review
npm run test:browser
```

The inventory includes committed paths since the merge base, tracked local edits and untracked non-ignored paths. It groups files for human review, checks the diff and lockfile metadata, then runs builds, automated tests, view rendering, site verification and `npm audit --audit-level=high`. An audit fetch failure is inconclusive. The audit queries npm about dependency metadata. Browser tests require Chrome or `NEX_BROWSER=msedge`. From an extracted archive without Git, use `npm run verify`, `npm audit` and the browser command separately.

Record the base, affected files, principal, expected decision, observed result and remaining operational risk for each change. Use synthetic accounts, isolated databases and service doubles. Keep targeted regression tests and run the full suite after fixes. Review changed paths that automation cannot judge. No test or inventory command merges, publishes or opens issues.

Live customer data, production credentials, paid model requests, a real Google consent grant, hosted infrastructure, native macOS and Linux execution, independent penetration testing and load testing were outside this local review.
