# n8n templates for documentation and procurement teams

Import a JSON file from `templates/` into n8n. Both workflows use built-in nodes, store credentials in n8n and use the America/Sao_Paulo time zone. Apify and OpenAI usage may incur charges. Use a test collection, sheet and private notification channels for the first run.

## Shared setup

1. Create a Header Auth credential with name `Authorization` and value `Bearer YOUR_APIFY_TOKEN`. Attach it to the Actor request and **Read Saved Dataset**.
2. Assign the remaining credentials listed below. Set a unique `stateStoreName` for each monitored scope and leave `replayDatasetId` empty for normal runs.
3. Test with the manual trigger before activating the schedule. Limit the initial crawl or search to a few records. Only process content you can share with the configured services.

## [Website changes to Qdrant and chat](templates/rag-delta-to-vector-db.json)

The [RAG Delta Crawler](https://apify.com/kanavra/rag-delta-crawler) checks HTTP validators and hashes of extracted Markdown daily at 04:00. The workflow sends changed text to OpenAI and stores each page as a new revision. A completed write and an exact point count are required before older revisions for the URL are removed. A deleted event removes all points for its URL. Crawl errors and invalid content are reported as skipped.

- Create a dedicated Qdrant collection with a single unnamed 1536-dimensional cosine vector and keyword payload indexes on `metadata.sourceUrl` and `metadata.revision`. Use the same cluster endpoint without a trailing slash in the Qdrant credential and **Workflow Configuration**. Match the collection in **Qdrant Knowledge Base Tool**.
- Attach Qdrant credentials to all four Qdrant HTTP requests and the chat tool. Attach OpenAI credentials to the embedding request, query embeddings and chat model. Set the Slack channel ID and connect Slack.
- Set a public site with a sitemap. Configure the path filter before seeding. Start with a small, complete sitemap. A capped crawl can miss sitemap removals. Avoid overlapping runs.
- Test a new page, a repeat crawl, a shorter revision and a deletion. Check the Qdrant payloads and Slack counts. Ask chat a question with a known source and check the citation.

Each page uses one embedding request. Pages exceeding 128 chunks or 6,000 characters per chunk are skipped. Provider token limits still apply. A failed check or cleanup can leave multiple searchable revisions. The replacement is not atomic. Reprocess the saved dataset before continuing.

## [Brazilian public tender screening](templates/pncp-daily-alerts-telegram.json)

The [PNCP Actor](https://apify.com/kanavra/pncp-brazil-tenders) fetches new and amended notices on weekdays at 08:00. Connect OpenAI, Google Sheets OAuth2, Telegram and Slack. Configure the company profile, filters, destination IDs and score threshold in **Company & Search Config**.

Create the `Tenders` tab and paste this tab-separated header into A1.

```text
pncpControlId	deltaStatus	fitScore	priority	recommendedAction	estimatedValueBrl	buyerName	state	city	modalityName	proposalClosesAt	matchedKeywords	rationale	keyRisks	pncpUrl	reviewStatus
```

The tracker uses `pncpControlId` as its match key. The workflow checks IDs returned by the Sheets node before routing alerts. An open bid at or above the threshold qualifies for Telegram unless the recommendation is SKIP. Slack summarizes the rest, listing up to 15 active notices with review cases first. Closed notices contribute only to the closed count. Check `CHECK_SCORE` and `CHECK_DEADLINE` rows manually against PNCP. Offset-free timestamps use São Paulo time. Confirm all bid decisions with a person.

## Recover a failed run

The Actors can advance their state before downstream work succeeds. A fresh crawl or search may omit affected records.

1. Pause the schedule. Find the corresponding successful Actor run in Apify Console and copy its default dataset ID. Check that the data belongs to this workflow and no newer changes have been applied.
2. Set `replayDatasetId` to that ID and run manually. The workflow reads the saved records without launching the Actor. Replay the entire dataset only while it is available. It can repeat API charges and notifications. Replaying older data can undo more recent changes.
3. Verify the destination, clear the ID and resume scheduling. For an empty delta, the workflow stops without sending a report.

## Validation

Run `node --test workflows.test.cjs` for offline regression checks. They exercise exported JavaScript with simulated inputs. Test the actual import, credential bindings and service responses separately.
