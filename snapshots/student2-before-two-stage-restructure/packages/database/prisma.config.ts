import dotenv from 'dotenv';
import { defineConfig, env } from 'prisma/config';

dotenv.config({ path: '../../.env' });

export default defineConfig({
  // Explicitly disable the unrelated preview feature. This also avoids
  // relying on an omitted experimental configuration value in Prisma 7.10.
  experimental: {
    externalTables: false,
  },
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: env('DATABASE_URL') },
});
