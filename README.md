# FeedbackTrace

## Sistem Pengelolaan Umpan Balik untuk Quality Assurance yang Berkesinambungan

FeedbackTrace is a two-stage feedback quality-assurance platform for university academic-administration services. It combines **adaptive feedback-form generation** with **student feedback intelligence** so that an initial survey can identify issues and targeted follow-up surveys can examine them in greater depth.

## Research components

| Owner | Research component | Main output |
|---|---|---|
| Student 1 · Proposal 1 | Adaptive Feedback Form Generation | Initial Form 1, adaptive diagnostic Form 2A/2B/2C, respondent-group targeting and form approval |
| Student 2 · Proposal 2 | Student Feedback Intelligence | Aspect-level findings with sentiment, reasons, verified evidence, consolidation, minority-feedback preservation and staff review |

### Two-stage workflow

1. Student 1 prepares one general Form 1 from approved service indicators and the agreed institutional context.
2. Students submit initial scores and open-text feedback.
3. Student 2 analyzes responses into aspect-level findings, sentiment, reasons and evidence.
4. Student 2 identifies issues that need deeper investigation and proposes respondent-group criteria.
5. Student 1 uses approved findings and criteria to generate up to three focused follow-up forms.
6. The system targets respondents according to their service experience and the admin-approved eligibility rules.
7. Student 2 analyzes the follow-up responses, compares relevant groups and links them to initial findings.
8. Staff reviews the combined findings and evidence to support continuous quality assurance.

See [the architecture and data flow](docs/architecture/two-stage-feedback-workflow.md).

## Scope for the capstone prototype

- Institutional context: Universitas Mercu Buana; the initial service domain is academic administration, with the prototype focused on Layanan Unit.
- Form scope: one general Form 1 and up to three diagnostic follow-up forms for the main demonstration.
- Respondent groups: affected students, unaffected users, potentially affected students and previously resolved cases. A respondent may match more than one group when the eligibility rules allow it.
- Initial taxonomy: approximately 5–10 service aspects, refined against the annotated dataset.
- Data: a planning target of 150–300 synthetic comments with ground-truth labels. Real university feedback may be used only with authorization and anonymization.
- AI: hosted LLM inference through GroqCloud; this project does not train a foundation model.
- Human control: AI proposes questions, findings and grouping criteria. Staff approve forms and findings, and university personnel retain responsibility for decisions.

**Out of scope:** Importance–Performance Analysis (IPA), university-document RAG, automated policy recommendations, full SSO/academic-database integration, and automated institutional decisions. The previous Task B IPA prototype has been moved to the archive and is not part of the current research scope.

## Technology and shared infrastructure

- Web: Next.js 15, React 19 and TypeScript
- API: NestJS 11 and TypeScript
- Data: PostgreSQL 17 and Prisma ORM 7
- Background processing: Redis 7 and BullMQ
- AI inference: GroqCloud through the shared Groq service
- Shared contracts: Zod and TypeScript
- Local infrastructure: Docker Compose

The existing Node.js platform, authentication, PostgreSQL/Prisma, Redis/BullMQ, Groq integration and staff dashboard are retained. Student-specific prompts, processing logic, endpoints, UI and evaluation remain isolated in their respective development branches.

## Repository structure

```text
apps/
  api/
    src/
      shared/                  # Shared Groq and embedding services
      auth/                    # Staff authentication and guards
      student-feedback-intelligence/                  # Student 2 Feedback Intelligence engine (legacy internal source path)
      form-builder/            # Student 1 implementation workspace
  web/
    app/                       # Shared staff dashboard
    components/
      form-builder-workspace.tsx
packages/
  contracts/                   # Shared Zod handoff and form contracts
  database/                    # Prisma schema and migrations
docs/
  architecture/
  development/
demo/
  student-2-feedback-intelligence/ # Student 2 synthetic sample CSVs and demo guide
archive/
```

The API and user-facing module are named Student Feedback Intelligence (`/api/v1/feedback-intelligence`). The internal `apps/api/src/student-feedback-intelligence/` source directory remains temporarily for compatibility with the existing tested implementation; do not use the old Student 2 name for new documentation or features. The root evaluation command is `npm run evaluate:student-2`. See the [Student 2 API guide](docs/nodejs/student-2-api.md), [evaluation guide](docs/nodejs/student-2-evaluation.md), and [shared contracts](docs/nodejs/student-2-contracts.md).

## Branch workflow

- `main` — shared, runnable integration baseline; merge completed work here through pull requests.
- `feature/student-1-adaptive-form-generation` — Student 1's Proposal 1 implementation.
- `feature/student-2-feedback-intelligence` — Student 2's Proposal 2 implementation.

Each student commits only to their own branch. Pull the latest `main` regularly, keep shared contract changes coordinated, and open a PR from the student branch into `main` when a segment passes its acceptance checks. Do not develop directly on `main`.

The pre-split Student 2 and Task B development histories are consolidated into the canonical archive branch `archive/pre-student-split-student-feedback-intelligence-task-b`. The original branch tips remain available as merge parents for traceability, but are no longer active development targets. The earlier Laravel/Python work remains under `legacy/*`. See [branch strategy](docs/development/branch-strategy.md) and [archive notes](archive/README.md).

## Development progress

- [Student 1 — Adaptive Feedback Form Generation](docs/development/student-1-progress.md)
- [Student 2 — Student Feedback Intelligence](docs/development/student-2-progress.md)
- [Combined development overview](docs/development/development-progress.md)

Progress is based on the current code audit and is not a statement of research results. A feature is not considered complete until its tests and segment acceptance criteria pass.

## Run locally (PowerShell)

Requirements: Node.js 22.16+, Docker Desktop, and a Groq API key.

```powershell
Copy-Item .env.example .env
# Add JWT_SECRET, GROQ_API_KEY, DATABASE_URL, REDIS_HOST and REDIS_PORT to .env
docker compose up -d
npm install
npm run db:generate
npm run db:migrate
npm run db:seed:staff
```

Run each service in a separate terminal:

```powershell
npm run dev:api
npm run dev:worker
npm run dev:web
```

Open http://localhost:3000. API health is at http://localhost:8001/health.

## Privacy and safe data handling

- Do not send names, NIM/student IDs, email addresses or other direct identifiers to GroqCloud.
- Keep identity-to-pseudonym mapping separate from feedback content, and use it only with consent and an approved access process.
- If Form 1 is anonymous and has no permitted linking identifier, recruit the follow-up respondents again or distribute group-specific links; do not infer that the same person can be contacted.
- Synthetic demonstration data must be labelled synthetic. It must not be presented as evidence of actual UMB student satisfaction.
- Never commit `.env`, API credentials, real student comments, private university documents or identity mappings.
