# FeedbackTrace

## Sistem Pengelolaan Umpan Balik untuk Quality Assurance yang Berkesinambungan

FeedbackTrace is a combined two-stage feedback quality-assurance platform for university academic-administration services. It brings together **Student 1 — Adaptive Feedback Form Generation** and **Student 2 — Student Feedback Intelligence** in one application.

## Research components

| Owner | Research component | Main responsibility |
|---|---|---|
| Student 1 · Proposal 1 | Adaptive Feedback Form Generation | Initial Form 1, diagnostic follow-up Forms 2A/2B/2C, form review and approval, respondent eligibility and targeting |
| Student 2 · Proposal 2 | Student Feedback Intelligence | Aspect-level analysis, sentiment, reason extraction, verified evidence, consolidation, minority-feedback preservation, problem identification and follow-up assessment |

## Two-stage workflow

1. Student 1 prepares the general Form 1 from approved service indicators and the agreed institutional context.
2. Students submit initial ratings and open-text feedback.
3. Student 2 analyzes the responses into aspect-level findings, sentiment, reasons and evidence.
4. Student 2 identifies issues requiring deeper investigation and derives proposed respondent-group criteria from observed feedback metadata.
5. Student 1 uses staff-approved findings and criteria to prepare up to three focused follow-up forms.
6. Deterministic eligibility rules and staff approval control who may receive each follow-up form.
7. Student 2 analyzes follow-up responses, assesses relationships to initial findings and compares respondent groups.
8. Staff reviews the integrated findings and evidence to support continuous quality assurance.

See [the two-stage architecture](docs/architecture/two-stage-feedback-workflow.md) and the [project testing and step-by-step demo guide](docs/nodejs/testing-and-demo-guide.md).

## Institutional and prototype scope

- Institutional context: Universitas Mercu Buana; the initial domain is academic administration, with the prototype focused on Layanan Unit.
- Form scope: one general Form 1 and up to three diagnostic follow-up forms.
- Respondent groups: affected students, unaffected users, potentially affected students and previously resolved cases. Group membership may overlap when approved eligibility rules support it.
- Initial taxonomy: approximately 5–10 service aspects, refined against the annotated dataset.
- Data: a planning target of 150–300 synthetic comments with ground-truth labels. Real university feedback may be used only with authorization and anonymization.
- AI: hosted LLM inference through GroqCloud; the project does not train a foundation model.
- Human control: AI proposes forms, findings and respondent criteria. Staff approve forms and findings; institutional personnel retain responsibility for decisions.

**Out of scope:** Importance–Performance Analysis (IPA), university-document RAG, automated policy recommendations, full SSO/academic-database integration and automated institutional decisions. The earlier Task B IPA prototype remains in `archive/legacy-task-b-ipa/`.

## Current implementation status

- **Student 2:** the revised Student Feedback Intelligence API includes CSV import, privacy filtering, Groq-based analysis, evidence/reference validation, deterministic consolidation, minority-view preservation, staff review, problem identification, follow-up assessment and integrated two-stage assessment. Dataset, evaluation and regression-test assets are included.
- **Student 1:** the shared dashboard workspace, two-stage contracts and API workspace specification are present. The production form-generation API, form persistence/versioning, staff approval/publishing workflow, deterministic eligibility engine and distribution module are **not yet implemented**. See [Student 1 progress](docs/development/student-1-progress.md).
- A visible workspace scaffold must not be counted as a completed form-generation feature. The integrated two-stage process still requires an end-to-end demonstration and human evaluation.

## Technology

- Runtime: Node.js 26.15.0 LTS and npm 11.21.3
- Web: Next.js 16.5.1, React 19.3.1 and TypeScript 5.9
- API: NestJS 11 and TypeScript 5.9
- Data: PostgreSQL 17 and Prisma ORM 7
- Background processing: Redis 7 and BullMQ 5
- AI inference: GroqCloud through the shared Groq service
- Shared contracts: Zod and TypeScript
- Local infrastructure: Docker Compose

Prisma ORM 7 has passed the repository's Node 26 CI and local generation/build checks, but its published system requirements do not list Node 26. Treat that as tested in this application rather than a vendor-certified support guarantee.

## Repository structure

```text
apps/
  api/src/
    auth/                         # Staff authentication and guards
    shared/                       # Shared Groq and embedding services
    form-builder/                 # Student 1 API implementation workspace
    student-feedback-intelligence/ # Student 2 analysis and assessment
  web/
    app/                          # Combined staff dashboard
    components/
      form-builder-workspace.tsx
      student-feedback-intelligence-workspace.tsx
packages/
  contracts/                      # Student 1/Student 2 shared Zod contracts
  database/                       # Prisma schema and migrations
docs/
  architecture/
  development/
demo/
  student-2-feedback-intelligence/
archive/
  legacy-task-b-ipa/
```

The Student 2 API is exposed under `/api/v1/feedback-intelligence`. The root evaluation command is `npm run evaluate:student-2`. See the [Student 2 API guide](docs/nodejs/student-2-api.md), [evaluation guide](docs/nodejs/student-2-evaluation.md), and [shared contracts](docs/nodejs/student-2-contracts.md).

## Branch strategy

- `main` — shared stable integration baseline.
- `feature/student-1-adaptive-form-generation` — Student 1 implementation branch.
- `feature/student-2-feedback-intelligence` — combined Student 1 + Student 2 application/integration branch; not the old Task A/Task B product scope.

The two student branches retain ownership of their research components. The Student 2 branch carries the complete combined application baseline so both components can be developed and tested together. Student 1 changes should be integrated through reviewed pull requests. Do not develop directly on `main`.

The former Task A and Task B implementation history is retained in `archive/pre-student-split-task-a-task-b`; the old IPA code is also kept under `archive/legacy-task-b-ipa/`. The earlier Laravel/Python work remains under `legacy/*`.

## Run locally (PowerShell)

Requirements: Node.js 26.15.0, npm 11.21.3, Docker Desktop and a Groq API key.

```powershell
node --version
npm --version
Copy-Item .env.example .env
# Configure JWT_SECRET, GROQ_API_KEY, DATABASE_URL, REDIS_HOST and REDIS_PORT.
npm install
npm run db:generate
npm run db:deploy
npm run db:seed:staff
```

If healthy FeedbackTrace PostgreSQL and Redis containers are already running on ports 5432 and 6379, reuse them; do not create duplicate containers with the same container names or ports. Otherwise start the services with `docker compose up -d`.

Run each process in a separate terminal:

```powershell
npm run dev:api
npm run dev:worker
npm run dev:web
```

Open http://localhost:3000. API health is at http://localhost:8001/health.

## Tests and builds

```powershell
npm test
npm run build
npm run validate:student-2:dataset
```

The root `npm test` command automatically builds internal contracts and prepares the generated Prisma package before starting Vitest.

## Privacy and safe data handling

- Do not send names, NIM/student IDs, email addresses or other direct identifiers to GroqCloud.
- Keep identity-to-pseudonym mapping separate from feedback content, and use it only with consent and an approved access process.
- If Form 1 is anonymous and has no permitted linking identifier, recruit follow-up respondents again or distribute group-specific links; do not assume the same person can be contacted.
- Synthetic demonstration data must be labelled synthetic. It must not be presented as evidence of actual UMB student satisfaction.
- Never commit `.env`, API credentials, real student comments, private university documents or identity mappings.
