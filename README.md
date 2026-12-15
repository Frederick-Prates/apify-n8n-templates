# Free n8n Workflow Templates for Rust Apify Actors (`kanavra`)

Ready-to-import **n8n** workflow templates powered by ultra-fast **Rust** Apify Actors (256 MB RAM, sub-second cold starts, fair Pay-Per-Event pricing).

## Included Templates

| Template | Use Case | Apify Actor |
| :--- | :--- | :--- |
| [`templates/rag-delta-to-vector-db.json`](./templates/rag-delta-to-vector-db.json) | Daily incremental RAG sync (HTTP `304` + semantic SHA-256 diff → Upsert `new`/`modified` chunks & prune `deleted` URLs) | [`kanavra/rag-delta-crawler`](https://apify.com/kanavra/rag-delta-crawler) |
| [`templates/pncp-daily-alerts-telegram.json`](./templates/pncp-daily-alerts-telegram.json) | Alertas diários de Licitações Públicas do Brasil (PNCP — Lei 14.133) filtrados por palavra-chave, UF e valor em R\$ direto no Telegram / Slack / WhatsApp | [`kanavra/pncp-brazil-tenders`](https://apify.com/kanavra/pncp-brazil-tenders) |

## Quick Setup (2 Minutes)

1. Create a free Apify account (**\$5/month free credits**): https://apify.com *(replace with your `?fpr=YOUR_AFFILIATE_ID` link once approved in the Apify Affiliate Program)*
2. Copy your **Personal API Token** from **Apify Console → Settings → API & Integrations**.
3. In **n8n**, click **Add workflow → Import from File** and select one of the `.json` files in `templates/`.
4. Paste your Apify API token into the HTTP Request node's `Authorization: Bearer YOUR_APIFY_TOKEN` header, customize your target URLs or keywords, and activate the Schedule Trigger!
