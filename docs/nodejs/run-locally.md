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
- PostgreSQL 17
- Redis 7 and BullMQ 5

NestJS remains on major version 11 because the current API uses its stable module architecture and no Nest 12-only capability is needed for the Node 26 experiment. Prisma remains at major version 7 for the first test pass to isolate whether the runtime works before attempting the significantly larger Prisma 8 API migration.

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

    npm test
    npm run build

To apply checked-in migrations in deployment, run `npm run db:deploy` after building the database workspace. Do not use migrate dev as a production migration command.

## Test status and limitations

A successful GitHub Actions run is required before this branch can be considered compatible. A successful run with Prisma 7 would demonstrate that this application works in the test environment, but it would not override Prisma's published support matrix. If Prisma 7 fails on Node 26, the next supported path is to evaluate Prisma 8's Node 26-compatible API on this test branch; that is a separate ORM migration, not a routine runtime bump.
