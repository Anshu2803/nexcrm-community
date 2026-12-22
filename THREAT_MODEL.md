# NexCRM Community threat model

Applies to the 1.4 pilot. Review whenever a data source, role, deployment path, host permission or release channel changes. The [security review](SECURITY-REVIEW.md) records the baseline and evidence. The [agent guide](AGENT-GUIDE.md) describes operator settings.

## What needs protection

- Customer records, prices, invoices, case history, staff messages, documents and audit history need confidentiality and integrity. An employee should only see the subset allowed by company policy.
- Password verifiers, onboarding links, cookies, enrolled-device secrets, model keys, OAuth codes and tokens grant access or incur cost. They require separate lifecycles.
- Pending edits and backups must survive restarts, conflicts and recovery without silently overwriting newer work or restoring revoked access.
- An installer or web update runs with the recipient's trust. Its provenance and separation from production data matter as much as the live host.

## Deployment and trust boundaries

```text
Public visitor --> static download page + synthetic demo --> release archive
                                                                |
                                             reviewed installation on host
                                                                |
Employee browser / installed web app <-- HTTPS or loopback --> Node host
       |                                                 |      |       |
       +-- IndexedDB encrypted workspace and queue        |      |       +-- protected SQLite and documents
                                                         |      +-- in-process CRM MCP tools
                                                         +-- optional destinations
                                                               local Ollama
                                                               model API or operator gateway
                                                               Google OAuth and MCP search
                                                               public web search for lead chat
                                                               operator-approved MCP search
Administrator --> protected backup --> separate recovery directory
```

One company has one private host, OS identity, key and data directory. The OS account, administrators, reverse proxy, installed code and release maintainers are privileged. An operator with those privileges can access plaintext during use. Use dedicated accounts, disk encryption, authenticated updates and a private network. A browser extension or a compromised unlocked device can see what the signed-in person sees. Separate staff browser profiles.

Treat public visitors, unsigned-in requests, client parameters, stale browser state, external responses, file contents and model output as untrusted. Consider mistakes by authorized staff and changes in access during an operation. A server controlled by a different organization remains outside the company boundary even if a user has connected it.

## Access policy

People join by a one-time invitation. Only an administrator can change company policy, manage access, request CSV exports and create portable backups. Administrators can read company records. Staff messages are participant-scoped. Managers see assigned work for themselves and direct reports. Other staff see their own assigned work. Accounts, contact directory entries, products, campaigns and solutions can be shared. Out-of-scope phone numbers are masked. Directory entries can still contain names and email addresses.

The server derives identity from the session and applies `visible` and `snapshot`. Filtering in a view is a convenience. A search, document or MCP result must respect the same server scope. An offline copy is a previously authorized snapshot. Revocation reaches it on the next successful check.

## Risks, safeguards and remaining decisions

| Actor and boundary | Risk and impact | Current safeguards and test evidence | Remaining work or owner |
| --- | --- | --- | --- |
| Visitor to company API | Unauthorized reads, enrollment or changes | Host and origin checks, application request header, one-use links, session checks, no-store responses and an idle timeout. See `tests/installation.test.mjs` and `tests/installable.test.mjs`. | Operator protects first-run links, terminates HTTPS and limits network access and request volume. |
| Employee to another employee's work | Exposure through reports, files, approvals or summaries | Server ownership checks, named reviewers, scoped snapshots and document parent checks. See `tests/offline.test.mjs` and `tests/agent.test.mjs`. | Administrator reviews shared directory policy, reporting lines and departing staff. |
| Lost or disconnected device to shared state | Stale access, lost edits or cross-account replay | Encrypted IndexedDB, 72-hour lease, actor and device binding, operation receipts, record versions and explicit review after discarded edits. See `tests/offline.test.mjs`. | Remote wipe while offline is unavailable. Secure the device and preserve pending work before resetting profiles. |
| CRM account to outside model | Unintended disclosure, stale approval or cost | Built-in analysis by default, administrator policy, per-user encrypted keys, explicit one-use preview, fresh evidence check and settings invalidation. See `tests/agent.test.mjs`. | Review destinations, retention, routing and spending limits. A sent request cannot be recalled. |
| External text to agent | Misleading answers or unintended tool use | Host-selected read-only tools, one user-selected search, limited projections and plain text output. Private CRM analysis supplies no model tools. Lead chat can request public web search only. See `agent/mcp.mjs` and `agent/providers.mjs`. | Check recommendations against records. Approved remote services can misrepresent their behavior. Use scoped credentials and restrict outbound network access. |
| OAuth callback to host | Wrong-account linking or credentials in logs | Session-bound state and PKCE, ten-minute flow, scoped consent, fixed callback and client-side URL cleanup. See `tests/agent.test.mjs` and `tests/browser.mjs`. | Operator suppresses callback query logging. Users must revoke grants at the issuer when required. |
| Uploaded file to another employee | Untrusted content opened locally or excessive storage | Parent scope, revision ownership, extension and size limits. See `team.mjs`. | File type enforcement is limited. No bundled malware scanner or company-wide storage quota. Use external scanning and capacity monitoring. |
| Storage and recovery to operator | Data loss, unwanted credentials restored or metadata exposed | Protected payloads, portable backup with passphrase, separate restore directory, no agent settings in supported backups. See `protection.mjs`, `recovery.mjs` and backup tests. | Protect the entire disk and independent backup copies. Some identity and filename metadata remain readable. Preserve original keys for raw snapshots. |
| Build system to installer or public demo | Unreviewed executable, dependency or company data distributed | Lockfile, dependency notices, site file allowlist, ZIP checks, launcher self-test and gated release workflow. See `verify-site.mjs` and `windows/package.py`. | Launcher is unsigned. Verify release provenance and externally trusted checksums. Review upstream runtime, containers and workflow dependencies on updates. |
| Busy client or unavailable service to host | Slow service or inability to save | Request and response limits, timeouts, per-user agent concurrency, local reports and offline queue. | Host loads authorized data in memory and uses synchronous SQLite operations. Operator monitors memory, disk, backups and proxy traffic. Capacity has not been certified. |

## Lead chat in 1.4.1

Public search is distinct from the private CRM report. Sending a search is an explicit disclosure of the typed query to the selected model and search service. The server constructs the transcript, accepts no supplied CRM snapshot, binds recent context to a specific session and provider, and invalidates it on credential or policy changes. The host keeps bounded recent context in memory for up to 15 minutes of inactivity. Search costs can apply even on a free model. Operators should limit spending at providers.

Search text can be inaccurate or malicious. Only HTTP(S) addresses from provider citations or Brave results become source links. The host does not visit those pages. Review the visible hostname and the company before opening a link or saving a lead. Model output cannot create records. A user must review and submit a normal lead form with the existing CRM permissions and duplicate checks.

## Review and response

For changes, name the actor, the information or action involved, the boundary and the expected decision. Keep a focused test using synthetic records. Record observed results separately from risks that depend on deployment. A maintainer reviews the change and residual risk before distribution.

If external access is in doubt, disable it in **CRM agent**, revoke provider credentials at their issuers and review audit events. For a lost device revoke its enrollment and disable the employee account if needed. Preserve evidence without copying raw secrets or customer data to an issue. For a recovery incident restore into a fresh directory, verify representative records and documents, then re-enroll devices and reconnect services. If distribution integrity is uncertain, pause publication and rebuild from a reviewed revision.
