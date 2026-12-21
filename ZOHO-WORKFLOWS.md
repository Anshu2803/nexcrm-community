# Zoho CRM workflow analysis and Nex CRM implementation

## What was examined

This review uses Zoho's public product guides, published API contracts and setup examples. A reference to a Zoho feature describes its documented behavior. It does not establish how Zoho implements its private infrastructure. Nex CRM Community has its own storage, user interface and AI logic. It requires no Zoho tenant, OAuth grant or paid API.

## What connects the modules

Zoho describes a module as a collection of records with fields and relationships. The API exposes related lists as named relationships with metadata, while a related-record request retrieves the rows associated with a particular parent. In a sales workflow this lets a rep start on a company, inspect the people working there, open one opportunity and schedule a task without searching separate systems. The UI also groups modules into teamspaces. Module membership and authorization are separate design concerns.

Nex CRM 1.3 stores company accounts as records. Migration groups legacy contact names for review. People can link to separate same-name accounts, open parent companies and retain historical labels on quotes and invoices. Department presets and favorites customize navigation. Authorization is checked separately on the host.

Sources include [Zoho's data model](https://help.zoho.com/portal/en/kb/crm/crm-reference/product-architecture-and-reliability/articles/zoho-crm-s-core-data-model-and-how-you-extend-it-safely), [sidebar and teamspaces](https://help.zoho.com/portal/en/kb/crm/using-crm-for-everyone/zoho-crm-next-gen-ui/articles/faqs-next-gen-ui), [related-list metadata](https://www.zoho.com/crm/developer/docs/api/v8/related-list-meta.html) and [related records](https://www.zoho.com/crm/developer/docs/api/v8/get-related-records.html).

## Sales cycle

| Zoho workflow | Why it matters | Community behavior and boundary |
| --- | --- | --- |
| Capture and assign leads | Qualify an inquiry before opening a forecastable deal. | Enter source, contact, value, stage, priority, owner, close date and notes. A qualified lead can create a reminder. No web forms or lead-import connector. |
| Convert a lead | Reuse an existing relationship and carry the sales context forward. | Link an existing contact first. A qualified, proposal or negotiation lead can create a linked deal. A repeated conversion returns that deal. Converted leads leave the open queue and remain in history. Conversion can add a contact and select or create a company account. |
| Manage opportunities | Separate sales execution from the prospecting queue. | Move between discovery, proposal and negotiation, or mark a deal won or lost. Negotiation requires a contact and date. Closing requires an actual date. There is one deal pipeline. |
| Assess the pipeline | Compare value, likelihood, target and outcomes. | Open values sum to gross pipeline. Weighted revenue is the sum of open amounts multiplied by win probability. Won amount divided by the company target gives target attainment. Win rate counts closed outcomes only. |
| Keep work visible | Reps need a dated next step and management needs a clear exception queue. | Link a task to a deal or contact, complete it, filter by owner and date, and inspect missing or overdue work. Calls and meetings can be recorded as history. Calendar synchronization is outside this release. |
| Switch perspectives | Focus on a subset or compare stages. | Lead and deal boards offer drag-and-drop, editable stages, list mode and filters. Forecast results export to CSV. Zoho's custom and shared cross-module views are broader. |

For example, a 100,000 deal at 40% contributes 40,000 to weighted open revenue. Marking it won removes 100,000 from open pipeline and adds 100,000 to closed revenue for its close period. Neither amount represents a received payment.

See [lead conversion](https://help.zoho.com/portal/en/kb/crm/sales-force-automation/leads/articles/convert-leads), [multiple pipelines](https://help.zoho.com/portal/en/kb/crm/customize-crm-account/pipelines/articles/multiple-sales-pipeline), [forecasts](https://help.zoho.com/portal/en/kb/crm/sales-force-automation/forecasts/articles/creating-and-working-with-forecasts) and [list views](https://help.zoho.com/portal/en/kb/crm/customize-crm-account/managing-module-views/articles/list-view).

## Process controls, automation and service

Zoho differentiates workflow rules that react to events from Blueprint transitions that govern a change of state. A transition has eligibility, required information or actions, and consequences. For example, the right to advance a deal could depend on a sales role, advancement could require pricing details and the resulting stage could create an activity.

Nex checks record visibility and ownership on the server before a change, validates stage-specific fields, then saves the record, audit event and optional task in one SQLite transaction. The workflow origin includes the record ID so repeating a trigger does not schedule duplicate reminders. Administrators can enable three built-in triggers. Workqueue records single-reviewer decisions. The editor does not implement arbitrary conditions, Deluge functions, approval chains or scheduled communications.

Cases are an internal service queue. Staff can create, prioritize, assign, discuss, resolve and close work. Critical, high, medium and low targets use 4, 12, 24 and 48 elapsed hours from opening. Waiting does not pause the clock. Closing requires prior resolution and prevents more replies. There are no outbound notifications, business-hour calendars or customer-facing logins in this edition.

See [Blueprint transition design](https://help.zoho.com/portal/en/kb/crm/process-management/blueprint/articles/design-a-blueprint) and [workflow scenarios](https://help.zoho.com/portal/en/kb/crm/automate-business-processes/workflows/articles/workflow-scenarios).

## Staff permissions and deployment

Zoho exposes profiles to grant operational privileges and uses separate mechanisms for sharing records. A module's presence in a sidebar alone does not enforce authorization. In Community the administrator controls employee membership and assignment. Each employee receives a filtered view. The company contact directory is intentionally shared. The same visibility rules limit records used for the assistant. Employees cannot invite others or change company rules.

A local Node service owns a single company SQLite file. User credentials, sessions, records and administrative history are stored separately. Client requests are validated again on the server. Users receive an HTTP-only session cookie. Editing checks a record version. A user can refresh stale data rather than overwriting a colleague's change. HTTPS is required for the office origin. The data model prioritizes local installation and small teams. Large datasets, multi-site replication and granular field-level restrictions would need a different design.

See [Zoho profile permissions](https://help.zoho.com/portal/en/kb/crm/security-control/profile-management/articles/manage-profile-permissions).

## AI coverage and evaluation

Zoho describes Zia features such as record scoring, recommendations, conversational queries and communication analysis. Zoho documents training-data requirements for particular prediction features. Claiming a reliable win probability from a new company's handful of deals would be misleading. This release keeps the employee's win probability separate from text classification and the deadline rules.

| Input | Processing | Result |
| --- | --- | --- |
| Open case subject, description and most recent reply | Local word-frequency classifier using a small labeled example set | Suggested topic or no confident topic |
| Recent call or meeting note and open lead notes | Same classifier using the current employee's visible records | Flag for buying interest, possible churn or service topic |
| Close dates, tasks, ownership and case deadlines | Deterministic rules | Review queue with links back to the source record |
| Counts of open deals, risks, late work and text signals | Optional local Qwen2.5 via Ollama | A brief suggestion that must be checked by a person |

Test before rollout by reviewing representative messages labeled by staff, measuring missed and incorrect flags per category, and adjusting the training examples. The included examples are English and synthetic. No accuracy or revenue uplift claim has been established. The model does not autonomously contact anyone. It does not infer individual employee performance.

See [Zia capabilities](https://help.zoho.com/portal/en/kb/crm/zia-artificial-intelligence/zia/articles/zia-overview), [prediction requirements](https://help.zoho.com/portal/en/kb/crm/faqs/zia/articles/why-doesn-t-zia-analyze-my-data-2-4-2026), [Qwen2.5](https://ollama.com/library/qwen2.5:1.5b) and [Ollama generation API](https://docs.ollama.com/api/generate).

## Further product scope

The [Zoho feature catalog](https://www.zoho.com/crm/features.html) covers substantially more than this implementation. Community 1.3 includes campaign attribution, products, quotes, orders, invoices, suppliers, meeting check-ins, knowledge articles and a report builder. See the release notes in README.md for coverage. Integrated telephony, outbound sequences, multicurrency conversion, custom modules, marketplace extensions, corporate SSO, native mobile builds and developer API parity remain outside this release. None of those features is represented by a nonfunctional navigation item.
