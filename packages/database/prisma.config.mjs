import dotenv from 'dotenv';
import { defineConfig } from 'prisma/config';

// Workspace scripts execute from packages/database, so the project-level
// environment file is two directories above this workspace.
dotenv.config({ path: '../../.env' });

export default defineConfig({
  experimental: {
    externalTables: false,
  },
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  // Client generation does not connect to PostgreSQL. Keep the URL optional
  // here so "prisma generate" also works in clean CI environments.
  // migrate/dev and deploy still require a valid DATABASE_URL.
  datasource: {
    url: process.env.DATABASE_URL ?? '',
  },
});
