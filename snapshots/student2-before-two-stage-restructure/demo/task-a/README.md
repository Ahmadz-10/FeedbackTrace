# FeedbackTrace Task A demo package

This folder contains synthetic feedback only. It is safe for a local demonstration and contains no real student identifiers or institution records.

## Contents
- sample-feedback.csv: ten synthetic comments covering queue delays, staff behavior, digital-service issues, access, conflicting information, an empty comment, and a neutral observation.

## Start the application
From the repository root, follow docs/nodejs/run-locally.md:

1. Configure root .env with a local JWT secret, staff email/password, PostgreSQL and Redis settings, and a Groq API key if you intend to run live inference.
2. Run docker compose up -d.
3. Run npm install, npm run db:generate, npm run db:deploy, and npm run db:seed:staff.
4. Start API, worker, and web in three terminals using npm run dev:api, npm run dev:worker, and npm run dev:web.
5. Sign in with the staff account configured by your local .env.
6. Open Feedback batches, upload demo/task-a/sample-feedback.csv, and wait for the database-backed progress indicator to finish.
7. Open the batch and inspect original comments, status, aspects, sentiment, reason, and exact evidence quotes.
8. Open Finding review, inspect supporting feedback and minority viewpoints, make an edit if needed, then approve one finding.
9. Verify only the approved finding appears in GET /api/v1/task-a/findings/approved-export.

The Groq model is nondeterministic. Use the sample themes as an inspection guide, not exact expected classifications. Review the model's aspect, sentiment, and evidence against each source comment before approving a finding.

## Expected demo observations
- Ten records are imported.
- One empty comment should be saved as a skipped analysis record with an empty_comment quality flag.
- The remaining comments are eligible for model analysis.
- Comments may produce more than one aspect mention (for example, staff friendliness and waiting time).
- A finding must have at least one exact quote verified against its original source comment.
- Distinct feedback respondents, rather than raw mention counts, are used for support counts.
- Staff review is persisted in PostgreSQL and only approved findings are exported to Task B.

## Recovery and troubleshooting

### Redis is unavailable
The CSV batch remains saved in PostgreSQL, but queueing should return an explicit error and set the batch to failed. Start Docker Desktop and Redis, confirm docker compose ps, then open the failed batch and choose Retry analysis. Do not upload the same CSV repeatedly just to retry a queue failure.

### Groq key is missing or provider request fails
Confirm GROQ_API_KEY is set in the root .env, restart API and worker, and check provider quota/network status. The app persists per-record failure and batch partial/failure status. Retry the batch only after correcting the provider issue. Do not paste the key into GitHub, chat, screenshots, or logs.

### Migration or Prisma client error
Confirm PostgreSQL is healthy, run npm run db:generate, then npm run db:deploy. Use a disposable development database for migration experiments; do not reset a database containing real feedback.

### Dashboard is not updating
Confirm the API and worker are both running. The dashboard refreshes from persisted batch status and progress; reload the page and inspect the batch summary endpoint if necessary.

## Presentation preparation checklist
Before a formal demonstration, capture your own screenshots from the running application showing:
1. Staff sign-in (do not reveal the password).
2. CSV import and batch list.
3. Batch progress and completed detail.
4. Original comment beside verified evidence.
5. Finding review with source comments and minority views.
6. Approved-only Task B export response (use synthetic IDs only).

Record a short backup walkthrough locally. Do not commit screenshots or recordings containing real student data, bearer tokens, passwords, or API keys. The repository does not contain a live-Groq screenshot or recording because those require your local credentials and browser session.
