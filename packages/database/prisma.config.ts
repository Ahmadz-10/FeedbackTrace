import dotenv from 'dotenv';
import { defineConfig } from 'prisma/config';

// Resolve the root .env from the database workspace when npm runs this script.
dotenv.config({ path: '../../.env' });

export default defineConfig({
  experimental: {
    externalTables: false,
  },
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  // Prisma Client generation does not connect to PostgreSQL.
  // Migrate/deploy commands still need a valid DATABASE_URL.
  datasource: {
    url: process.env.DATABASE_URL ?? '',
  },
});
