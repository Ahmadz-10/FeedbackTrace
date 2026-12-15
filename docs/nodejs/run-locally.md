# Running the combined FeedbackTrace application

This branch contains the combined Student 1 + Student 2 project scope and is pinned to Node.js 26 LTS.

All commands below use PowerShell from the repository root.

## Required runtime

- Node.js 26.15.0 (pinned in `.nvmrc`)
- npm 11.21.3 (declared by the root `package.json`)

Verify first:

    node --version
    npm --version

Expected output:

    v26.15.0
    11.21.3

Do not use Node 27 alpha for this project branch.

## Project components

- Student 1 — Adaptive Feedback Form Generation: the dashboard workspace and shared two-stage form contracts are present. The production generation API, form persistence/versioning, staff approval/publishing workflow, deterministic eligibility engine and distribution are still to be implemented.
- Student 2 — Student Feedback Intelligence: the API supports CSV import, feedback analysis, evidence validation, consolidation, staff review, problem identification, follow-up assessment and integrated assessment.
- Shared services: NestJS 11, PostgreSQL 17, Prisma 7, Redis 7/BullMQ 5 and GroqCloud.

## Prerequisites

- Docker Desktop (unless using already-running PostgreSQL and Redis containers)
- Groq API key for live feedback analysis

## Environment

    Copy-Item .env.example .env

Set a long random `JWT_SECRET`, `GROQ_API_KEY`, `DATABASE_URL`, `REDIS_HOST`, `REDIS_PORT`, `STAFF_EMAIL` and `STAFF_PASSWORD`. Keep secrets in the root `.env`; do not commit it.

## Database and queue

If healthy FeedbackTrace containers already expose PostgreSQL on port 5432 and Redis on port 6379, reuse them. Do not run Compose again if it would create duplicate container names or collide with occupied ports.

If no local services are running:

    docker compose up -d

Then:

    npm install
    npm run db:generate
    npm run db:deploy
    npm run db:seed:staff

The Prisma configuration loads the root `.env` file through the workspace-relative path. `db:deploy` applies the checked-in migrations without resetting existing data. This combined branch adds Student 2 rating/survey metadata and follow-up diagnostic-context migrations.

## Run three processes

Terminal 1:

    npm run dev:api

Terminal 2:

    npm run dev:worker

Terminal 3:

    npm run dev:web

Web: http://localhost:3000

API health: http://localhost:8001/health

The staff dashboard includes Student Feedback Intelligence views and the Adaptive Feedback Forms workspace. The Student 1 workspace is a scaffold, not an active form-generation service.

## Tests and production build

    npm test
    npm run build
    npm run validate:student-2:dataset

The root `npm test` command runs a pretest step that builds the internal contracts package, generates Prisma Client and builds the database workspace before starting Vitest.

To run the synthetic Student 2 evaluation smoke test:

    npm run evaluate:student-2 -- --train apps/api/src/student-feedback-intelligence/evaluation/fixtures/train.synthetic.jsonl --test apps/api/src/student-feedback-intelligence/evaluation/fixtures/test.synthetic.jsonl --predictions apps/api/src/student-feedback-intelligence/evaluation/fixtures/predictions.synthetic.jsonl

The CI workflow uses the paths relative to the API workspace. For local invocation, use the full repository-relative paths above.

For deployment, use `npm run db:deploy`; do not use `migrate dev` as a production migration command.

## Runtime support note

The current CI run and local checks verify this application's current Prisma 7 stack under Node.js 26. Prisma 7's published system requirements do not list Node.js 26, so this is empirical project verification rather than a vendor-certified Prisma support guarantee. NestJS remains on major version 11 because no Nest 12 migration is required for this architecture.
