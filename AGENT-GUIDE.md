# NexCRM agent guide

## Find leads on the web

1. Open **CRM agent → Providers**. A company administrator must enable **External access**. Save your preferred model and key. Your existing saved provider can be reused.
2. Choose **Lead chat** or **Leads → Find web leads**. Confirm the model in the composer. Describe the market and location, for example “Find manufacturers expanding in Pune. Explain the evidence and give me their websites.”
3. **Search web** sends the typed query immediately. It does not attach your CRM records, email, files or another conversation. Model and search fees can apply. The first response summarizes prospects and lists clickable public sources. No usable sources means no shortlist.
4. Ask a follow-up such as “Compare the top two” or “Summarize these leads”. **Send** passes the source summaries and recent turns to the same model. Use **New search** to change providers, research another market or refresh the evidence.
5. Review a candidate's source. **Add lead** opens a draft containing the page title, address and available snippet. Edit the fields and click **Save lead** to add it. A source may describe multiple companies. Verify company names, relevance and any claims before saving.

[OpenRouter web search](https://openrouter.ai/docs/guides/features/web-search) uses the web plugin, which can cost money even with a free model. [OpenAI web search](https://developers.openai.com/api/docs/guides/tools-web-search) requires a GPT model that supports the web search tool. For Ollama or LiteLLM, save a personal [Brave Search API key](https://api-dashboard.search.brave.com/app/documentation/web-search/get-started) in **Providers**. Brave receives your search even when the summarizer is local. There is no silent switch to another provider.

The host keeps the original response and up to three recent exchanges in session memory, with bounded lengths. Follow-ups use this context without requesting another search. Inactivity expires the context after 15 minutes. Signing out, changing credentials or disabling access invalidates it. The public demo always uses three fictional companies and makes no external requests.

## Ask a question

Open **CRM agent → Ask**, select a suggestion and choose **Analyze CRM**. Try “What is our weighted pipeline?” or “Find Northstar”. Automatic uses keywords and quoted names. Choose **CRM focus** to direct the search yourself.

| Focus | Evidence |
| --- | --- |
| Overview | Counts of open work, overdue items and risks |
| Sales pipeline | Open and won values, weighted forecast using saved probabilities and deals at risk |
| Priorities | Flagged work such as overdue invoices, tasks and service cases |
| Record search | Names, titles, companies and other displayed details across 14 record types |

The built-in analysis uses rules. In a connected workspace the host calls one of four read-only [Model Context Protocol tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) on a fresh view of records you can access. The report lists up to eight linked records. Follow the links to verify the result. The offline copy and demo run the same rules directly. Sync pending edits before asking about the latest changes.

## Choose a model

External access starts off. Local analysis needs no API key. On a protected installation an administrator can open **CRM agent → Providers → Enable external access**. Only enable it if company rules allow staff to share information with external services. The AI setting in **Automation** also controls models and connectors. Each user saves their own selection in **Providers**.

| Choice | Configuration |
| --- | --- |
| [OpenRouter](https://openrouter.ai/docs/api-reference/overview) | Use **Load available models**, type in **Model ID** to filter, and enter your OpenRouter key. Pick a text model, including an open-weight model if desired. OpenRouter may route requests to a downstream provider. |
| [OpenAI GPT](https://developers.openai.com/api/docs/guides/text) | Enter an OpenAI API key and a GPT model ID enabled for your project. A ChatGPT login alone does not authorize API calls. NexCRM uses the Responses API with `store: false`. |
| [Ollama](https://docs.ollama.com/api/chat) | On the company host, install Ollama and a local model, for example `ollama pull qwen2.5:1.5b`. Set `OLLAMA_NO_CLOUD=1` for the Ollama service and restart it. Use **Load available models** to choose an installed model. The desktop host uses loopback port 11434. External access can stay off. |
| LiteLLM or another compatible gateway | Set `NEX_LLM_BASE_URL` on the CRM host to a trusted API base such as `http://127.0.0.1:4000/v1` and restart. NexCRM appends `/chat/completions`. Enter the gateway model alias and optional user key. This option requires external access even for a loopback gateway. |

**Save provider** saves your preferred model. In **Ask**, select an analysis provider and choose **Review sources**. Read the question, summary, numbered records, any search results and destination before **Send for analysis**. This sends one request. Provider charges and retention policies may apply. If the five-minute preview expires or relevant records or credentials change, review again. Models can make mistakes. CRM analysis has no model-directed tools. Web tools are restricted to **Lead chat**.

## Search Gmail, Google Calendar or Google Drive

An administrator configures the private host once.

1. In a company Google Cloud project, enable the relevant Workspace API and corresponding [Google Workspace MCP service](https://developers.google.com/workspace/guides/mcp-server-tools). The service names are `gmailmcp.googleapis.com`, `calendarmcp.googleapis.com` and `drivemcp.googleapis.com`.
2. Follow the [Google MCP client configuration](https://developers.google.com/workspace/gmail/api/guides/configure-mcp-server) and [OAuth web flow](https://developers.google.com/identity/protocols/oauth2/web-server). Configure the consent audience, allowed testers and requested scopes. Create a **Web application** client with **Use this client for an AI-powered agent** enabled. Copy the exact redirect URI from **MCP connectors → Configure Google and custom MCP servers**. A standard personal installation uses `http://127.0.0.1:4313/agent`. A team uses its private HTTPS origin followed by `/agent`.
3. Supply `NEX_GOOGLE_CLIENT_ID` and `NEX_GOOGLE_CLIENT_SECRET` to the private host process and restart it. Keep secrets out of source files, URLs, the public site and diagnostic logs. The Compose service passes through these environment variables. Suppress callback query strings in reverse proxy logs. Workspace policies or Google verification requirements may restrict access.

Each employee chooses **Connect** for each service and completes consent in the same browser. In **Ask**, choose an additional source and enter the search separately. Pressing **Search** sends that search to the selected service immediately. No other connector runs. Use built-in analysis to review the results without sending them to a model.

| Connector | Example search | Tool and Google scope suffix |
| --- | --- | --- |
| Gmail | `from:buyer@example.com newer_than:30d` | [search_threads](https://developers.google.com/workspace/gmail/api/reference/mcp/tools_list/search_threads) · `gmail.readonly` |
| Calendar | `Quarterly review` | [search_events](https://developers.google.com/workspace/calendar/api/v3/reference/mcp/tools_list/search_events) · `calendar.events.readonly` |
| Drive | `Northstar pricing` | `search_files` · `drive.readonly` |

The host uses Google's `/mcp/v1self` endpoints and requests up to five results. Gmail uses the last returned message per thread. Calendar searches the primary calendar. Drive wraps the text in a full-text query. Only selected summary fields are displayed. Interactive MCP form prompts, mailbox synchronization, file downloads and write operations are outside this integration.

## Add another MCP search

The host operator may set `NEX_MCP_SERVERS` to a JSON array of up to 12 approved servers, then restart. Replace this fictional address with a trusted endpoint.

```json
[{"id":"wiki","name":"Company wiki","url":"https://wiki.example.com/mcp","tool":"search_docs","argument":"q"}]
```

Use [Streamable HTTP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) over HTTPS or loopback HTTP. Endpoints cannot contain credentials, a query or a fragment. Use a unique lowercase ID and a search, find, lookup or list tool with a single string parameter named `query`, `q`, `text` or `search`. The tool must advertise `readOnlyHint: true`. The employee can enter a bearer token when connecting. Provide only search permissions. A tool annotation is a claim by the service, so verify the service and constrain host network access independently. The preview can contain up to 4,000 characters of connector text.

## Remove access and recover

**Disconnect** removes a saved connector locally. Revoke the app in the Google Account or revoke the bearer token at its issuer as well. **Remove key and reset** clears a provider key. Disabling company access blocks use but retains saved settings. Disconnect accounts before retiring a host.

The host encrypts personal credentials separately from ordinary CRM state. They are excluded from offline copies, portable backups and snapshots made by `backup.mjs`. After recovery an administrator must enable external access again and users must reconnect. Account disablement and password changes clear that account’s settings. The audit log records actions and provider or tool identifiers. Do not paste passwords, tokens or unnecessary customer details into questions.
