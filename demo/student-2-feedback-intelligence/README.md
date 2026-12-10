# FeedbackTrace — Student 2 Demo Package

This folder contains synthetic feedback examples for the **Student 2 — Student Feedback Intelligence** component. The examples contain no real student identifiers or institutional records.

## Contents

- `sample-feedback.csv`: ten synthetic Form 1 comments with ratings, feedback IDs, question IDs, dates and language hints.
- `sample-comments-only.csv`: the same type of feedback represented by a single `comment_text` column. This demonstrates that import does not require feedback IDs or question IDs.\n- `sample-follow-up-feedback.csv`: six synthetic Form 2A/2B/2C responses using respondent-group metadata and a mix of rated/unrated responses.

## Run the live demo

From the repository root, follow `docs/nodejs/run-locally.md`:

1. Configure the root `.env` with a local JWT secret, staff email/password, PostgreSQL and Redis settings, and a Groq API key if live inference will be used.
2. Start services with `docker compose up -d`.
3. Install dependencies and prepare the database:
   ```powershell
   npm install
   npm run db:generate
   npm run db:deploy
   npm run db:seed:staff
   ```
4. Start API, worker, and web in three terminals: `npm run dev:api`, `npm run dev:worker`, and `npm run dev:web`.
5. Sign in with the staff account configured in `.env`.
6. Open **Feedback Batches** and upload `demo/student-2-feedback-intelligence/sample-feedback.csv`, `demo/student-2-feedback-intelligence/sample-comments-only.csv`, or `demo/student-2-feedback-intelligence/sample-follow-up-feedback.csv`.
7. Wait for the batch progress to finish, then inspect original comments, aspect mentions, sentiment, reasons, and evidence quotations.
8. Open **Findings & Evidence** and inspect source comments and minority viewpoints. Use staff review to edit, approve, or reject findings.
9. Only staff-approved findings are available to Student 1 through:
   `GET /api/v1/feedback-intelligence/findings/approved-for-form-generation`.

The Groq model is nondeterministic. Treat the sample themes as an inspection guide, not exact expected classifications. Review each aspect, sentiment, reason and evidence against the original comment before approving a finding.

## Expected demo observations

- Ten initial-stage records are imported from the Form 1 sample; six follow-up records can be imported separately from the Form 2 sample.\n- Rating values and scale bounds are preserved on each record and displayed in batch details; they are not sent to the LLM.
- The comments-only CSV is accepted even though it has no explicit feedback IDs or question IDs; missing feedback IDs are generated during import.
- The empty comment is stored as a skipped analysis record with an `empty_comment` quality flag.
- Other comments are eligible for analysis when the API, worker, database, Redis and Groq configuration are available.
- A single comment may produce multiple aspect mentions, such as staff friendliness and waiting time.
- Evidence quotations are checked against the original source comment.
- Support counts use distinct feedback/respondent records rather than raw mention counts.
- Staff review is persisted in PostgreSQL. Only approved findings are shared with Student 1.

## Troubleshooting

### Redis unavailable
The CSV batch remains stored in PostgreSQL, but queueing returns an error and the batch can be retried after Redis is restored. Start Docker Desktop, confirm `docker compose ps`, and retry the existing batch instead of repeatedly importing the same CSV.

### Groq key missing or provider failure
Confirm `GROQ_API_KEY` in the root `.env`, restart API and worker, and check provider quota/network status. The app records per-record errors and batch partial/failure status. Never put the API key in Git, screenshots, chat messages, or logs.

### Migration or Prisma error
Confirm PostgreSQL is healthy, then run `npm run db:generate` and `npm run db:deploy`. Use a disposable development database for migration experiments; do not reset a database containing real feedback.

### Dashboard not updating
Confirm API and worker are both running. The dashboard reads persisted batch progress; reload and inspect the batch summary endpoint if necessary.

## Presentation checklist

Capture your own screenshots from the running application showing staff sign-in (without credentials), CSV import, batch progress, comments with verified evidence, finding review and the approved-only handoff response. Use synthetic IDs only. Do not commit screenshots containing real student data, bearer tokens, passwords or API keys.
