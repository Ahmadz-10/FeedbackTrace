# FeedbackTrace — Project Testing and Step-by-Step Demo Guide

**Branch:** `feature/student-2-feedback-intelligence`  
**Guide date:** 16 December 2026

## 1. Current demo scope

| Component | Status | Demonstrable functionality |
|---|---|---|
| Student 2 — Student Feedback Intelligence | Implemented with automated tests | CSV import, Groq analysis, aspect/sentiment/reason extraction, evidence validation, consolidation, staff finding review, problem identification, follow-up assessment and integrated assessment. |
| Shared dashboard and staff authentication | Implemented | Login, overview, batches, findings/evidence and language switching. |
| Student 1 — Adaptive Feedback Form Generation | Workspace scaffold only | The Adaptive Forms page shows the intended structure. Production AI form generation, form persistence/versioning, approval/publishing, respondent eligibility and distribution are not active. |

Do not present Adaptive Forms as a working AI form generator. The current demo demonstrates Student 2 plus a separately prepared follow-up CSV, not a complete automatic Form 1-to-Form 2 workflow. AI output is nondeterministic; verify each proposed finding and evidence quote against the original comment.

## 2. Demo files

All demo files are in `demo/student-2-feedback-intelligence/`.

| File | Purpose | Records |
|---|---|---:|
| `sample-feedback.csv` | Initial Form 1-style comments with IDs, question IDs, ratings and dates | 10 |
| `sample-comments-only.csv` | Demonstrates that only `comment_text` is required | 10 |
| `sample-follow-up-feedback.csv` | Form 2A/2B/2C-style follow-up responses with respondent groups | 6 |

The first two files each contain nine non-empty comments and one empty comment. The empty comment should be stored as skipped with an `empty_comment` quality flag. The comments-only importer should generate feedback IDs automatically.

## 3. Prerequisites

- Node.js **26.15.0** and npm **11.21.3** (see `.nvmrc`).
- Docker Desktop unless PostgreSQL 17 and Redis 7 are already running.
- A Groq API key for live AI analysis.
- Internet access for package installation and Groq requests.

From PowerShell, go to the repository root (the directory containing the root `package.json`). The local path previously used was:

```powershell
cd "C:\Users\Hp\Downloads\Capstone Project\Project\FeedbackTrace-Node"
```

Update the branch:

```powershell
git fetch origin
git switch feature/student-2-feedback-intelligence
git pull --ff-only origin feature/student-2-feedback-intelligence
```

Check runtime versions:

```powershell
node --version
npm --version
```

Expected: `v26.15.0` and `11.21.3`. If PowerShell blocks `npm.ps1`, use `npm.cmd` instead of changing the machine-wide execution policy.

## 4. First-time local setup

### Step 1 — Configure the root environment file

```powershell
Copy-Item .env.example .env
```

Open `.env` and configure these values. Keep other defaults unless your local ports or credentials differ.

```dotenv
API_PORT=8001
WEB_ORIGIN=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:8001
DATABASE_URL=postgresql://feedbacktrace:feedbacktrace@localhost:5432/feedbacktrace?schema=public
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_PASSWORD=
JWT_SECRET=replace-with-a-long-random-secret
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=llama-3.3-70b-versatile
GROQ_TEMPERATURE=0
GROQ_MAX_TOKENS=4096
STAFF_EMAIL=staff@example.edu
STAFF_PASSWORD=replace-with-a-unique-password-at-least-12-characters
STAFF_NAME=FeedbackTrace Staff
```

The staff password must be at least 12 characters. There is no shared default login password. The seed script creates/updates the account using `STAFF_EMAIL`, `STAFF_PASSWORD` and `STAFF_NAME`. Never commit `.env` or share the Groq key.

### Step 2 — Start PostgreSQL and Redis

Check existing containers first:

```powershell
docker compose ps
```

If healthy PostgreSQL and Redis containers already expose ports 5432 and 6379, reuse them. Do not create duplicate containers or collide with occupied ports. Otherwise:

```powershell
docker compose up -d
docker compose ps
```

Wait until both services are healthy/running.

### Step 3 — Install dependencies and prepare the database

```powershell
npm install
npm run db:generate
npm run db:deploy
npm run db:seed:staff
```

`db:deploy` applies checked-in migrations without resetting existing data. Do not use reset commands on a database containing feedback you need to keep.

## 5. Start the application

Open three PowerShell windows, each at the repository root.

**Terminal 1 — API**

```powershell
npm run dev:api
```

**Terminal 2 — background worker**

```powershell
npm run dev:worker
```

Keep this window running. Without the BullMQ worker, analysis jobs may remain queued/pending.

**Terminal 3 — web dashboard**

```powershell
npm run dev:web
```

Open:

- Dashboard: http://localhost:3000
- Public API health: http://localhost:8001/health

The health route should return JSON like:

```json
{"status":"ok","service":"feedbacktrace-node-api","version":"2.0.0"}
```

Sign in with the staff email/password from the root `.env`.

## 6. Automated tests

Run these from the repository root.

### A. API unit and regression tests

```powershell
npm test
```

The root `pretest` step builds contracts, generates Prisma Client and builds the database package before running the API Vitest suite. Expected: all tests pass.

### B. Full workspace build

```powershell
npm run build
```

Expected: contracts, database package, NestJS API and Next.js web application build successfully.

### C. Dataset structure/provenance validation

```powershell
npm run validate:student-2:dataset
```

Expected: 150 records (100 train, 25 development, 25 test), 100 initial and 50 follow-up records, with respondent-disjoint splits, valid taxonomy/evidence and synthetic-label disclosures.

### D. Evaluation-tool smoke test

```powershell
npm run evaluate:student-2 -- --train apps/api/src/student-feedback-intelligence/evaluation/fixtures/train.synthetic.jsonl --test apps/api/src/student-feedback-intelligence/evaluation/fixtures/test.synthetic.jsonl --predictions apps/api/src/student-feedback-intelligence/evaluation/fixtures/predictions.synthetic.jsonl --out student-2-smoke-evaluation.json
```

Expected: a JSON report named `student-2-smoke-evaluation.json`. This checks the evaluator and synthetic fixtures; it is not research-performance evidence.

### E. Optional development-label baseline

```powershell
npm run evaluate:student-2 -- --train apps/api/src/student-feedback-intelligence/datasets/v1/train.jsonl --test apps/api/src/student-feedback-intelligence/datasets/v1/gold-development.jsonl --out student-2-development-evaluation.json
```

This compares TF-IDF sentiment and keyword-aspect baselines with the available 25-row development gold file. It does not call Groq and does not measure the live LLM prompt.

**Gold-data warning:** live prediction exports must match the gold file's feedback IDs and original source text exactly. The ten-row demo batch does not match the 25-row `gold-development.jsonl`; do not export that demo batch against the 25-row gold file.

## 7. Manual functional test checklist

| Test | Action | Expected result |
|---|---|---|
| Authentication | Sign in with configured staff credentials. | Dashboard opens; invalid credentials are rejected. |
| API health | Open `http://localhost:8001/health`. | JSON response with `status: ok`. |
| Overview | Open Dashboard Overview. | Summary cards and recent batches/findings load. |
| Adaptive Forms scope | Open Adaptive Forms. | Notice confirms form generation/publishing/eligibility/distribution are not active. |
| Full CSV import | Import `sample-feedback.csv`. | Ten records imported and batch queued. |
| Comments-only import | Import `sample-comments-only.csv` as another batch. | Import succeeds; generated feedback IDs are assigned. |
| Empty comment | Inspect the blank sample record. | It is skipped with `empty_comment`; it is not sent to the LLM. |
| Queue processing | Keep API, worker, PostgreSQL and Redis running. | Progress advances to completed or partially completed. |
| Evidence traceability | Open batch details and inspect a mention. | Quote, validation status and original comment are visible. |
| Finding review | Edit, approve or reject a finding. | Status and review history persist. |
| Approved-only handoff | Inspect `/findings/approved-for-form-generation`. | Only staff-approved findings are returned. |
| Follow-up linkage | Import a response with a valid approved `related_finding_code`. | Response is linked. Unknown/unapproved codes are rejected. |
| Relationship review | Accept, reclassify or reject a relationship. | Review decision/history is saved. |
| Two-stage comparison | From the initial batch, select a follow-up batch and compare. | Linked/unlinked counts and integrated summaries are displayed. |
| Delete protection | Try deleting a queued/processing batch. | Active-batch deletion is blocked. Do not test destructive deletion on presentation data. |

Do not require exact model labels from each sample comment. Verify schema-valid output, source-supported evidence, saved results and reviewability.

## 8. Prepare the initial and follow-up demo

### Initial batch

Use `sample-feedback.csv`. In **Feedback Batches**, enter:

- Batch title: `Demo - Form 1 Initial Feedback`
- Survey period: `2026/2027 Odd Semester`
- Service domain: `Layanan Unit`
- CSV: `sample-feedback.csv`

Click **Import and Queue**. Ten records should import: nine with text and one intentionally blank.

**Optional:** the supplied initial file has no respondent-group metadata. To demonstrate follow-up target criteria, make a copy and add a `respondent_group` column with synthetic values such as:

| Feedback ID | Synthetic group |
|---|---|
| DEMO-001 | `affected_students` |
| DEMO-002 | `affected_students` |
| DEMO-003 | `unaffected_users` |
| DEMO-004 | `affected_students` |
| DEMO-005 | `affected_students` |
| DEMO-006 | `unaffected_users` |
| DEMO-007 | `affected_students` |
| DEMO-008 | `affected_students` |
| DEMO-009 | leave blank (empty comment) |
| DEMO-010 | leave blank (neutral factual statement) |

These are synthetic test assignments only, not real respondent classifications. Suggested target groups are not permission to contact students.

### Review initial findings

1. Open **Findings & Evidence**.
2. Select a finding about a theme genuinely supported by its source comments (for example, waiting time, portal access or information consistency).
3. Inspect the source comments and exact evidence quotes.
4. Edit the title/summary when necessary, or approve/reject the finding.
5. Approve only after checking the evidence.
6. Copy the exact `findingCode` of every approved initial finding.

Open the initial batch details and inspect **Problem identification and follow-up criteria**. This uses approved findings and observed respondent-group metadata. If no target criteria appear, check the group metadata and finding type.

### Prepare follow-up CSV

Make a copy of `sample-follow-up-feedback.csv`. Populate `related_finding_code` with the exact approved code from the initial Form 1 batch:

| Follow-up ID | Topic | Link to an approved finding about |
|---|---|---|
| DEMO-FU-001 | Queue impact | Service speed / waiting time |
| DEMO-FU-002 | No queue issue | Service speed / waiting time |
| DEMO-FU-003 | Portal access | Digital service usability |
| DEMO-FU-004 | Has not used portal | Digital service usability, if approved |
| DEMO-FU-005 | Information is now consistent | Information consistency |
| DEMO-FU-006 | Information still differs | Information consistency |

Leave a reference blank only when there is no appropriate approved finding; that response remains unlinked. The importer rejects non-existent or unapproved references.

To demonstrate question-aware diagnostics, add these optional columns to your copied file:

- `question_text` — the exact question answered by the respondent.
- `diagnostic_dimension` — one of `condition`, `frequency`, `impact`, `reason`, `resolution_status`.
- `respondent_id` — a pseudonymous identifier.

Suggested synthetic question values:

| Follow-up ID | Question text | Dimension |
|---|---|---|
| DEMO-FU-001 | Bagaimana kondisi antrean yang Anda alami? | `condition` |
| DEMO-FU-002 | Apa alasan Anda tidak mengalami antrean panjang? | `reason` |
| DEMO-FU-003 | Apa dampak gangguan portal terhadap proses layanan Anda? | `impact` |
| DEMO-FU-004 | Bagaimana pengalaman Anda menggunakan portal untuk layanan tersebut? | `condition` |
| DEMO-FU-005 | Apakah perbedaan informasi persyaratan sudah terselesaikan? | `resolution_status` |
| DEMO-FU-006 | Seberapa sering Anda menemukan perbedaan daftar dokumen? | `frequency` |

For synthetic unique-respondent counts, use IDs such as `DEMO-FU-R01` to `DEMO-FU-R06`. Never use names, NIMs or emails. Only populate `group_eligible_counts` when the eligible denominator is known and consistent; otherwise coverage should remain unavailable.

Upload the edited follow-up copy as a separate batch:

- Batch title: `Demo - Form 2 Follow-up Feedback`
- Survey period: `2026/2027 Odd Semester`
- Service domain: `Layanan Unit`
- CSV: edited follow-up sample

Click **Import and Queue** and wait for processing to finish.

## 9. 10–15 minute browser demo script

1. **Introduce the system (1 min).** Explain continuous QA, the two-stage concept, and that AI outputs are proposals subject to staff review.
2. **Sign in and overview (1 min).** Open `http://localhost:3000`, sign in, show batches/findings/pending reviews, and optionally switch English/Bahasa Indonesia.
3. **Show Student 1 workspace honestly (30 sec).** Open **Adaptive Forms**. Explain that this is a scaffold; generation, publishing, eligibility and distribution are not active.
4. **Import initial feedback (2 min).** Open **Feedback Batches**, upload `sample-feedback.csv`, queue analysis, show progress, then inspect the skipped blank and analyzed comments.
5. **Show insights and evidence (2 min).** Open **Findings & Evidence**, select a finding, and show aspects, sentiment, reason, support count, original comments and evidence validation.
6. **Human review and problem identification (2 min).** Edit/approve/reject as appropriate. Show target criteria in the initial batch; explain that target groups are suggestions, not contact authorization.
7. **Import follow-up responses (2 min).** Upload the edited follow-up CSV with approved finding codes, exact question text and diagnostic dimensions.
8. **Review relationships and compare stages (2 min).** In follow-up batch details, inspect and review a proposed relationship. Return to the initial batch, select the follow-up batch under **Two-stage integrated assessment**, and click **Compare two stages**.
9. **Close (1 min).** Summarize Student 2 capabilities and state that production Student 1 workflows and human-annotated evaluation remain outstanding.

Positive sentiment alone is not proof that an issue was resolved. Interpret relationship labels and follow-up trends against the actual response and evidence.

## 10. API routes

Student 2 base path: `/api/v1/feedback-intelligence`. These routes require JWT staff authentication; use the dashboard or provide a staff bearer token.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Public root health check. |
| GET | `/api/v1/feedback-intelligence/overview` | Workspace summary. |
| POST | `/api/v1/feedback-intelligence/batches` | Import and queue CSV. |
| GET | `/api/v1/feedback-intelligence/batches/:id/results` | Source responses, analysis, evidence and findings. |
| GET | `/api/v1/feedback-intelligence/batches/:id/problem-identification` | Approved findings and target criteria. |
| GET | `/api/v1/feedback-intelligence/batches/:id/follow-up-assessment` | Follow-up assessment. |
| GET | `/api/v1/feedback-intelligence/batches/:initialBatchId/integrated-assessment/:followUpBatchId` | Compare two batches. |
| GET | `/api/v1/feedback-intelligence/findings/approved-for-form-generation` | Approved Student 1 handoff. |
| POST | `/api/v1/feedback-intelligence/findings/:code/review` | Edit/approve/reject finding. |
| POST | `/api/v1/feedback-intelligence/feedback-records/:id/relationship-review` | Review follow-up relationship. |

## 11. Troubleshooting

| Problem | Check / action |
|---|---|
| PowerShell blocks `npm.ps1` | Use `npm.cmd`. |
| Wrong Node/npm | Install Node 26.15.0 and npm 11.21.3. |
| Docker unhealthy | Open Docker Desktop; inspect `docker compose ps`; start services with `docker compose up -d` if needed. |
| Ports 5432/6379 occupied | Reuse healthy existing services or intentionally update local connection settings; avoid duplicate containers. |
| Prisma/database error | Check `DATABASE_URL` and PostgreSQL; run `npm run db:generate` then `npm run db:deploy`. |
| Login rejected | Check `STAFF_EMAIL`/`STAFF_PASSWORD`, ensure 12+ characters, then run `npm run db:seed:staff`. |
| Batch remains pending | Ensure the worker terminal and Redis are running. |
| Groq error | Check `GROQ_API_KEY`, quota and network; restart API and worker after editing `.env`. Retry failed/partial batches. |
| Follow-up code rejected | Copy exact `findingCode` from an approved Form 1 finding. Pending/rejected/mistyped references are invalid. |
| Follow-up remains unlinked | Populate `related_finding_code`; blank references are allowed but not comparable to an initial finding. |
| No diagnostic fields | Add exact `question_text` and a valid `diagnostic_dimension`; the comment must state the detail. |
| No target criteria | Add respondent-group metadata to initial records and approve a relevant finding. |
| Unique counts/coverage unavailable | Supply pseudonymous `respondent_id`; coverage also needs valid `group_eligible_counts`. Do not invent denominators. |
| Dashboard stale | Keep API, worker and web processes running; check logs and refresh. |

## 12. Privacy and presentation rules

- Use only synthetic or authorized, anonymized data.
- Never send names, NIMs, email addresses or direct identifiers to GroqCloud.
- Do not commit `.env`, API credentials, real student feedback or identity mappings.
- Edit copies of demo CSVs; preserve the originals.
- Approve only findings whose source evidence has been checked.
- Do not describe synthetic labels as measured UMB student satisfaction.
- Do not interpret normalized rating values as satisfaction percentages without the original scale semantics.
- A relationship label is not proof of issue resolution; staff review and source evidence remain necessary.

## 13. Suggested closing explanation

> FeedbackTrace demonstrates how university service feedback can be transformed into traceable analysis. Student 2 processes comments, identifies aspects and sentiment, extracts reasons and evidence, consolidates findings for staff review, and compares linked follow-up responses. The system supports continuous quality assurance while keeping staff responsible for approval and interpretation. Production Student 1 form generation/distribution and human-annotated evaluation remain future implementation and validation work.

**Before presenting:** run the automated tests, start all three processes, sign in once, and import both prepared batches before the audience arrives if the live Groq connection is unreliable. Keep a screenshot or recording as a fallback; exclude passwords, tokens and API keys.
