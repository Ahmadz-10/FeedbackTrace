# Running the FeedbackTrace Node.js edition

This branch is an isolated compatibility test for Node.js 26 LTS. It does not change the stable Student 2 branch.

All commands below use PowerShell from the repository root.

## Required runtime

- Node.js 26.15.0 (pinned in `.nvmrc`)
- npm 11.21.3 (the npm version bundled with the tested Node.js release)

Verify first:

    node --version
    npm --version

Expected output:

    v26.15.0
    11.21.3

The project declares this runtime in the root `package.json`. Do not use Node 27 alpha for this test.

## Framework and tooling versions in this branch

- Next.js 16.5.x
- React and React DOM 19.3.x
- NestJS 11.x
- Prisma ORM 7.10.x (compatibility under Node 26 is being tested; Prisma 7's published system requirements do not list Node 26)
- TypeScript 5.9.x
- Vitest 5.1.x
- PostgreSQL 17
- Redis 7 and BullMQ 5

Next.js 16 uses the supported App Router setup and does not require this project to change its page or component architecture. Vitest 5 supports Node.js 22.12 and newer. The existing API tests use standard Vitest APIs; CI validates the upgrade.

NestJS remains on major version 11 because it already runs on Node 26 and the current API does not need Nest 12-only behavior. Prisma remains on major version 7 for this first test pass to isolate Node 26 behavior; its published requirements do not list Node 26, so treat this compatibility as empirically tested rather than vendor-certified.

## Prerequisites

- Docker Desktop
- Groq API key for live feedback analysis

## Environment

    Copy-Item .env.example .env

Set a long random JWT_SECRET, GROQ_API_KEY, STAFF_EMAIL and STAFF_PASSWORD. Keep secrets in the root .env; do not commit it.

## Database and queue

    docker compose up -d
    npm install
    npm run db:generate
    npm run db:migrate
    npm run db:seed:staff

Prisma CLI configuration loads the root .env file through the workspace-relative path. The configuration explicitly disables the unused external-tables preview feature.

## Run three processes

Terminal 1:

    npm run dev:api

Terminal 2:

    npm run dev:worker

Terminal 3:

    npm run dev:web

Web: http://localhost:3000

API health: http://localhost:8001/health

## Tests and production build

The root `npm test` command now builds the internal contracts package and prepares the generated Prisma package before running Vitest. This is necessary when running tests from a fresh checkout, before running the full production build.

    npm test
    npm run build

To apply checked-in migrations in deployment, run `npm run db:deploy` after building the database workspace. Do not use migrate dev as a production migration command.

## Test status and limitations

A successful GitHub Actions run is required before this branch can be considered compatible. A successful run with Prisma 7 demonstrates that this application works in the test environment, but it does not change Prisma's published support matrix. If a future environment exposes Prisma 7 runtime incompatibility, evaluate Prisma 8 separately: it is a Node 26-compatible release candidate with breaking API changes, not a routine runtime bump.
