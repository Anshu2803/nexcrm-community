# NexCRM Community

Open-source CRM for small teams. Manage accounts, leads, deals, activities, service cases, documents and approvals in one workspace. Run the main copy on your own computer and enable offline editing on employee devices.

**Version 1.4.1 · Pilot · MIT license**

[Download the 1.4.1 pilot ZIP](https://github.com/Anshu2803/nexcrm-community/releases/download/v1.4.1/NexCRM-1.4.1.zip) · [Release notes and checksum](https://github.com/Anshu2803/nexcrm-community/releases/tag/v1.4.1) · [Read the user guide](NexCRM-Guide.pdf) · [CRM agent setup](AGENT-GUIDE.md) · [License](LICENSE)

## Start here

- **Try the demo.** Open demo.html in the release archive. It uses fictional records and resets on refresh.
- **Windows x64.** Extract the complete release and run Nex CRM.exe. The launcher is unsigned. The package includes the Node runtime. Keep the app and runtime folders together.
- **macOS and Linux.** Install Node.js 24.14 or newer. From the extracted release folder, run `sh Start-Mac.command` or `sh start-linux.sh`. Use the private setup address printed in the terminal.
- **For employees.** Open your company invitation in Chrome. Choose Install app, then enable offline work in Sync & backup. All employees must join the same company address. Separate local hosts create separate databases.

## Build from source

See the [threat model](THREAT_MODEL.md) and [security review](SECURITY-REVIEW.md) for the access boundaries, pilot risks and the repeatable `npm run security:review` check.

To preview the public website, run `npm run build:site` and `npm run preview:site`. Open http://127.0.0.1:4315/. The separate preview server only serves the public pages and the matching local pilot ZIP when present. Public builds link to the published pilot ZIP. Update the three download links and the release notes link in download.html after verifying a new GitHub release.

Use Node.js 24.14 or newer and npm. From the repository root run the following commands.

```sh
npm ci
npm run verify
node launch.mjs
```

Open the one-time administrator address printed by the launcher. Keep it private. After setup, open http://127.0.0.1:4313 on the host. Version 1.4 keeps the 1.3 data directory. Read the recovery section before migrating data.

## Upgrading from 1.3.x

If a colleague changed the same record while you were offline, discarding your first edit now pauses later edits to that record for separate review. The decision survives an app restart. Unrelated edits keep their place in the queue. New edits only queue the fields you changed. Edits saved by 1.3.0 can still contain the entire form. Check each field before applying them.

1. Check each device for pending changes. Leave conflicts for review in the updated app. Keep the original browser profiles and their data.
2. Back up the host and keep the recovery passphrase separately. A host backup excludes unsynced device edits. Stop the running host and extract the new ZIP in a separate folder.
3. Start the new version with the same operating system account, data directory, key and company address. The 1.3 data folder stays the same. If you see first-time setup, stop and check your host configuration.
4. Reopen each device online. Reload the updated app and use **Sync & backup** to review each pending edit. Check both the record and the pending count before closing the app.

## Verify a release

Under **Actions**, select **Verify and release NexCRM 1.4**. A manual run builds the app from the lockfile, checks the browser workflows and Windows launcher, then opens the same ZIP on macOS and Linux. Both Unix runners start a fresh workspace, check the setup page and run the test suite. Keep the publish box off for a rehearsal. Only the original repository on main can publish this pilot with that option enabled. Check the ZIP against the attached SHA256SUMS.txt before distributing it.

To repeat the browser tests locally, run `npm run verify` and then `npm run test:browser`. The tests use installed Chrome by default. Set `NEX_BROWSER=msedge` to use Edge. Two isolated browser profiles share a temporary company, reload offline and review a conflict after reconnecting. A separate test runs the standalone demo, including the guided tour, keyboard shortcuts, reduced motion and reset.

## Publish the public website

Import this repository on Vercel. The included vercel.json builds only the download page, guide and fictional demo in site-dist. For Cloudflare Pages, use the build command `npm run build:site` and output folder `site-dist`. Open `site-dist/index.html` for the local preview. The particle tree supports click, swipe, tap and keyboard controls, with a still version for reduced motion. The public demo resets on reload. Company accounts, uploads and synchronization run on a separate private host with persistent storage. Never put customer data, login details, company backups or device keys in the public deployment.

## Contributing

Use a branch, add tests for changed behavior and run `npm run verify`. Use fictional data in issues and screenshots. Report security issues privately to the repository owner. This is an MIT-licensed project. The npm private flag prevents accidental package publication. See THIRD-PARTY-NOTICES.txt for dependencies.

## What changed

- Use the tour on Home, open month totals in Revenue outlook, and create an activity from My schedule. Use the sidebar to change departments, pin views and collapse groups. Ctrl+K searches. Alt+N opens Create.
- Accounts now have permanent IDs, billing and shipping addresses, parent companies, industry and annual revenue. Review imported groups with identical names. Open enquiries with the same title and contact require a duplicate check. Stage changes have timestamps. Customer labels are retained on issued documents.
- Use Workqueue for a named, single-reviewer approval. The recorded decision has no automatic effect on orders or invoices. Team messages refresh while open. The new-message indicator is local to the current app session. Reminders appear in the app and can be dismissed or snoozed for ten minutes. A new recurring task needs its own reminder.
- Documents accepts PDF, PNG, JPEG and plain text up to 5 MiB each. A matching file name on the same record creates a version. People with access to the linked record can download it. Directory contact files are shared. No malware scanner is bundled.

## Daily work

- **Sales**. Add campaigns, tag lead source and industry, and convert a qualified lead. Provide a company and contact if the lead has none. The lead score prioritizes follow-up using the saved stage, priority, contact, close date and the local text classifier. It is a ranking, separate from deal win probability. Lead and deal durations start at creation of the corresponding record. Deal type supports new and existing business.
- **Activities**. Schedule meetings in local time. Check in at a typed locality for a field visit or complete the meeting remotely. Log call outcomes or an outgoing email's most advanced known outcome under Contacts. These manual outcomes are separate from the agent’s optional Gmail search. A recurring activity creates one successor on completion. Monthly dates clamp to month end.
- **Commerce**. An administrator adds products with unique SKUs, tax rates and support dates. Open a contact's account or linked deal to create a quote. Add line items and percentage discounts. The server rounds each discount then tax to minor currency units. Save the draft, mark it sent, record acceptance, create a sales order, confirm it and issue an invoice with a due date. Sent invoices past their due date show as overdue until marked paid. These are internal status changes. No payment is taken and no email is sent. Use **Print / Save PDF** for a company document with a staff email and timestamp. Closing a deal remains a separate sales decision.
- **Procurement**. Administrators add vendors and order products at supplier prices. Mark an order received to update the cumulative units received in Products. This is a receipt count. It does not track stock on hand, returns or shipment deductions.
- **Service**. Add product and origin to a case, search Solutions and link an article. Articles and comments are shared with all employees. Keep customer details inside the case. Popularity measures links from accessible cases.
- **Reports**. All 36 guide reports are included. Vendors and Purchases have separate folders. Select **Build report** for a table, summary or matrix with filters. Custom layouts last for the current view. Email rates are based on manually entered outcomes, with clicks and replies counted as opens. Untracked legacy email entries appear only in activity reports. Revenue uses won deals attributed through converted leads. Owners see their permitted records. Administrators can request CSV exports.

## Host and access setup

For a standalone Windows x64 PC, start Nex CRM.exe from the extracted folder. Use the notification area to quit. Mac and Linux hosts require Node 24.14 or later. Run the included shell script from the extracted root, or run node launch.mjs local in this app directory. Open the private setup link and choose the currency before creating money records. Later, visit http://127.0.0.1:4313/ on the same machine. Setup links change when an unconfigured host restarts.

For a shared pilot, use one always-on host under one dedicated OS account. Sync all pending changes, stop the solo process and use Start-team.cmd on Windows or node launch.mjs team from this directory. Use the same data folder and key. Enter the exact HTTPS address, without a trailing slash, including an explicit non-default port. Option 1 expects an HTTPS reverse proxy on this host that preserves Host and forwards to 127.0.0.1:4313. Caddyfile.example is an internal DNS example, requiring IT-managed certificate trust. Option 2 takes a trusted PEM chain, unencrypted PEM key and a specific private interface address. Direct TLS uses TLS 1.3 and listens on the URL port. Prefer a high port such as 8443. Restrict access to staff through the company network or VPN. Never disregard certificate warnings. Neither option creates DNS, provisions a certificate, opens a firewall or installs a background service.

For unattended startup, configure the service manager to run node server.mjs with NEX_ORIGIN and PORT. For direct TLS also set NEX_CERT, NEX_KEY and NEX_BIND. A reverse proxy on the same host should use the default loopback bind. Protect startup logs containing the private administrator link. Each company needs its own OS user, data directory, key, origin and exposed port. Do not sync the live SQLite folder with a drive provider.

Under Employees choose Create link and share privately. The link lets the holder set a password once within 24 hours. No mail is sent. New link resets access when redeemed. There is one administrator, with no self-service recovery. Keep that account in a password manager. Administrator sessions and employee sessions lock after 15 minutes of inactivity or end after 12 hours.

| Scope | What is visible |
|---|---|
| Sales rep and Support | Assigned work, shared contacts and their email addresses, company accounts, solutions, products and campaigns. Phone numbers on contact cards are masked outside the assigned scope. |
| Manager | The same access plus a view of direct reports' assigned records and contact numbers. Owners and administrators edit assigned work. |
| Administrator | Employee management, sales and company data, settings, vendors, purchases, CSV exports, devices and encrypted backups. |
| Colleagues | Direct messages appear to participants. Administrators may see approval requests. Full backups include message text. A sidebar layout does not limit access. |

## Offline copy and sync

Install with a current desktop Chrome browser from the same trusted company URL. First use requires a connection. Use a dedicated browser profile per person and company. In Sync & backup enable a device with a separate 12+ character passphrase. The app uses an AES-GCM encrypted IndexedDB copy of the permitted workspace with a PBKDF2-derived key. A device token alone cannot sync records without an authenticated user session. The service worker caches public application files only. Device access requires a check-in within 72 hours. This is a client-enforced limit. A disconnected device cannot be remotely wiped immediately.

Accounts, contacts, leads, deals, tasks, meetings, contact history, staff messages, cases and internal replies can queue. Approval decisions and requests, conversion, commercial documents, uploads and downloads, exports, administration and backups require a connection. The app sends queued changes in order when active, on reconnect and on focus, then retrieves the permitted workspace. Retries use operation IDs. Conflicting changes pause the queue. Compare all fields before retrying or discarding. Close duplicate tabs if a stale local copy is reported. Do not clear browser storage, reset passwords, revoke devices or change roles before checking pending work. Role changes invalidate the affected user's and previous manager's device copies. An administrator can revoke a lost device even if it has unsynced work. The client removes revoked copies at the next check. Protect devices with full disk encryption.

## Recovery and upgrades

- The default host database is ~/.nex-crm-1.3/company.sqlite. Override the folder with NEX_DATA_DIR. Never point this release directly at a working 1.2 database. To rehearse migration, make a verified 1.2 snapshot using its original backup.mjs. Put a copy alone in a fresh directory named company.sqlite and set NEX_DATA_DIR to the directory. Run on an isolated test host. Verify users, amounts, documents and same-name contacts before cutover. Keep the original for rollback.
- New host records, audit actions, change details and file bodies use application-level AES-GCM in the supplied launchers. Windows uses a DPAPI-protected records.dpapi key under the service account. Unix launchers store a mode 0600 key at ~/.nex-crm-1.3.key. A managed base64 NEX_RECORD_KEY of 32 random bytes overrides automatic key management. Set it before first startup and retain it securely. Account metadata, filenames, old logs and some other fields remain readable. Encrypt the host disk. A raw snapshot from node backup.mjs also needs the original key and account.
- In Sync & backup, download an encrypted .nexbackup after everyone has synced. Save the 14+ character passphrase separately. Use Restore-backup.cmd or node launch.mjs restore. It creates a separate directory, checks integrity and serves the recovered copy locally on port 4314. Test sign-in, record totals and a document download. Stop with Ctrl+C. To switch databases after approval, stop both processes, keep the old folder, and set NEX_DATA_DIR to the verified recovery directory under the same account. Reissue pending invites, sign in and enable offline copies again. Recovery excludes sessions, invite codes, enrolled devices and unsynced work. Large backups require free memory for the complete archive.
- Optional Docker Compose uses a separate volume. Set NEX_ORIGIN to the HTTPS address and provide the private NEX_RECORD_KEY before docker compose up -d --build. The HTTPS proxy must connect to the host loopback port 4313. The optional model installer needs internet access. Protect the first-run link in the container logs. The supplied desktop bundle needs no Docker installation.

## AI options

For public prospect research, open **Leads → Find web leads**. Use a saved OpenRouter or OpenAI API key, or pair Ollama or LiteLLM with Brave Search. Chat answers include sources. Compare candidates in a follow-up, then review an editable draft before saving a lead. The demo uses fictional examples. See the [lead chat instructions](AGENT-GUIDE.md#find-leads-on-the-web).

Open **CRM agent** to ask about your pipeline, priorities or a customer by name. The connected app uses four read-only MCP tools on the signed-in employee’s records. Built-in analysis also works on offline copies and in the demo. For personal models, open **Providers**. For Gmail, Calendar, Drive or a host-approved search service, use **MCP connectors**. External access starts disabled. See the [agent guide](AGENT-GUIDE.md) for authorization, model choices, data previews and limitations.

The built-in MIT-licensed Naive Bayes text classifier runs automatically on English CRM text without a download. Its synthetic example set is in `lib/intelligence.js`. It checks current lead descriptions and notes, recent contact history and open cases with their latest reply. It separates billing, delivery, technical, purchasing and possible retention concerns. An ambiguous message can receive no label. The model is small, its labels need human review, and it does not estimate win probability. Financial forecasts use the percentages saved with deals. Rules calculate overdue tasks and risk flags independently.

For additional summaries, install [Ollama](https://ollama.com/) on the company server and run `ollama pull qwen2.5:1.5b`. Make sure Ollama is running on its default loopback port 11434. Open **AI insights**. Use **Reconnect** after the model download. The model is distributed separately under its [own license](https://ollama.com/library/qwen2.5:1.5b). Automatic briefings send the local model only counts for the signed-in user's view. It requests briefings when these counts change, while the workspace is open. It never grants the model tools, permissions to modify data or access to send email. Disable summaries under **Automation** if desired. An unavailable model leaves offline classification and rule-based checks working.

## Develop and test

The source archive includes the built application in `dist` and the standalone demo. With Node 24, run `npm ci`, `npm run build`, `npm test`, `npm run test:views` and `npm run demo`. The database tests use temporary folders and fictional employees. Run `npm run test:browser` after `npm run verify` with Chrome installed. The agent tests use simulated model, OAuth and MCP services. The showcase build only uses synthetic records. Never place a database, log, setup code or invitation in an archive or public repository.

The included [Zoho workflow analysis](ZOHO-WORKFLOWS.md) maps the modules and limitations. The software is intended for small teams on a trusted company network. It loads the permitted workspace into memory, uses SQLite and has no independent penetration test, load certification, enterprise SSO or high-availability service. Validate the access policy, backups, network controls and recovery process with a pilot before using sensitive records.

The MIT license applies to this Community edition. Third-party components retain their own notices. No Zoho, SAP or Qwen model files are bundled.
