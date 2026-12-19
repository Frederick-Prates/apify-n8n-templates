# Free n8n Workflow Templates for Rust Apify Actors (`kanavra`)

Production-ready, end-to-end **n8n** workflow templates powered by ultra-fast **Rust** Apify Actors (256 MB RAM, sub-second cold starts, fair Pay-Per-Event pricing). Both templates use built-in core + LangChain nodes, zero hardcoded secrets, full canvas **Sticky Notes**, and clean error/empty-delta handling following n8n Creator Library publishing criteria.

## Included Templates

| Template | Architecture & Use Case | Required Credentials | Apify Actor |
| :--- | :--- | :--- | :--- |
| [`templates/rag-delta-to-vector-db.json`](./templates/rag-delta-to-vector-db.json) | **Incremental RAG Sync to Qdrant + Live Q&A Agent** (25 functional nodes): HTTP `304` + semantic SHA-256 diff, empty-delta short-circuit, 4-way lifecycle routing (`deleted` prune, `modified` delete-before-reinsert, `new` upsert, `error` alert), OpenAI `text-embedding-3-small` embeddings, Slack run summary & error alerts, plus a built-in RAG Chat Agent citing `sourceUrl` | Apify Header Auth, Qdrant API, OpenAI API, Slack API | [`kanavra/rag-delta-crawler`](https://apify.com/kanavra/rag-delta-crawler) |
| [`templates/pncp-daily-alerts-telegram.json`](./templates/pncp-daily-alerts-telegram.json) | **AI-Qualified Brazil Public Tenders Pipeline (PNCP — Lei 14.133)** (15 functional nodes): weekday delta fetch (`onlyNew: true`), OpenAI `gpt-4o-mini` commercial qualification with Structured Output Parser (`fitScore`, `priority`, `recommendedAction`, `rationale`, `keyRisks`), Google Sheets CRM upsert (`pncpControlId`), urgent HTML-safe Telegram alerts for high-priority fits, and batched Slack daily digest for the rest | Apify Header Auth, OpenAI API, Google Sheets OAuth2, Telegram Bot API, Slack API | [`kanavra/pncp-brazil-tenders`](https://apify.com/kanavra/pncp-brazil-tenders) |

## Quick Setup

1. Create a free Apify account (**$5/month free credits**): https://apify.com
2. Copy your **Personal API Token** from **Apify Console → Settings → API & Integrations**.
3. In **n8n**, click **Add workflow → Import from File** and select one of the `.json` files in `templates/`.
4. Create a **Generic Credential → Header Auth** credential for the Apify HTTP Request node:
   - **Name:** `Authorization`
   - **Value:** `Bearer YOUR_APIFY_TOKEN`
5. Attach the remaining native n8n credentials listed in the table above (Qdrant, OpenAI, Slack, Google Sheets, Telegram), update the centralized **Configuration** `Set` node at the start of the workflow, and run the **Manual Trigger** once to verify end-to-end execution before activating the schedule!

> **Tip for RAG template:** Keep `qdrantCollection` in **Workflow Configuration** identical to the collection name (`docs_knowledge_base`) on **Qdrant Knowledge Base Tool** because the live Chat Trigger runs independently from the sync branch.
