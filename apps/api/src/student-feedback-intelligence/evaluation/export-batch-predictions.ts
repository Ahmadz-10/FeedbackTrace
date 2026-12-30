import { config } from 'dotenv';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@feedbacktrace/database';
import {
  assertPredictionRowsMatchGold,
  buildStudent2PredictionRows,
  type ExportFeedbackRecord,
} from './prediction-export.js';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../');
config({ path: resolve(repositoryRoot, '.env') });

function argumentValue(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

async function readGold(path: string): Promise<Array<{ feedback_id: string; text: string }>> {
  const content = await readFile(path, 'utf8');
  const lines = content.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) throw new Error('Gold file is empty: ' + path);
  return lines.map((line, index) => {
    let row: unknown;
    try {
      row = JSON.parse(line);
    } catch {
      throw new Error('Invalid JSON on gold line ' + (index + 1) + '.');
    }
    if (!row || typeof row !== 'object'
      || typeof (row as Record<string, unknown>).feedback_id !== 'string'
      || typeof (row as Record<string, unknown>).text !== 'string') {
      throw new Error('Gold line ' + (index + 1) + ' must contain feedback_id and text.');
    }
    return row as { feedback_id: string; text: string };
  });
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const batchIdText = argumentValue(args, '--batch-id');
  const batchCode = argumentValue(args, '--batch-code');
  const goldPathArgument = argumentValue(args, '--gold');
  const outputArgument = argumentValue(args, '--out');

  if ((batchIdText ? 1 : 0) + (batchCode ? 1 : 0) !== 1 || !goldPathArgument) {
    throw new Error(
      'Usage: npm run export:student-2:predictions -- --batch-id <id> --gold <gold.jsonl> [--out <predictions.jsonl>] ' +
      'or use --batch-code <code> instead of --batch-id.',
    );
  }

  const batchId = batchIdText ? Number(batchIdText) : undefined;
  if (batchIdText && (!Number.isSafeInteger(batchId) || (batchId ?? 0) < 1)) {
    throw new Error('--batch-id must be a positive integer.');
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is missing from the root .env file.');
  const goldPath = isAbsolute(goldPathArgument) ? goldPathArgument : resolve(repositoryRoot, goldPathArgument);
  const outputPath = outputArgument
    ? (isAbsolute(outputArgument) ? outputArgument : resolve(repositoryRoot, outputArgument))
    : resolve(repositoryRoot, 'student-2-predictions-' + (batchCode ?? batchId) + '.jsonl');

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  try {
    const batch = await prisma.feedbackBatch.findUnique({
      where: batchId ? { id: batchId } : { batchCode: batchCode! },
      select: {
        id: true,
        batchCode: true,
        status: true,
        records: {
          orderBy: { id: 'asc' },
          select: {
            feedbackId: true,
            commentText: true,
            analysis: {
              select: {
                status: true,
                diagnosticFindings: true,
                findingRelationship: true,
                aspectMentions: {
                  orderBy: { id: 'asc' },
                  select: {
                    aspectCode: true,
                    sentiment: true,
                    reasonCategory: true,
                    evidence: {
                      orderBy: { id: 'asc' },
                      select: { quote: true, startChar: true, endChar: true, status: true },
                    },
                  },
                },
              },
            },
            findingLinks: {
              select: {
                finding: {
                  select: {
                    findingCode: true,
                    singleFeedbackSupport: true,
                    minorityViews: true,
                    feedbackLinks: {
                      select: { feedbackRecord: { select: { feedbackId: true } } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!batch) throw new Error('Batch not found.');
    if (batch.status !== 'completed') {
      throw new Error('Batch ' + batch.batchCode + ' has status "' + batch.status + '". Export requires status "completed".');
    }

    const predictions = buildStudent2PredictionRows(batch.records as unknown as ExportFeedbackRecord[]);
    const goldRows = await readGold(goldPath);
    assertPredictionRowsMatchGold(predictions, goldRows);

    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, predictions.map((row) => JSON.stringify(row)).join('\n') + '\n', 'utf8');

    process.stdout.write(
      'Exported ' + predictions.length + ' Student 2 prediction rows from batch ' + batch.batchCode + '.\n' +
      'Gold IDs and original source text: exact match.\n' +
      'Output: ' + outputPath + '\n' +
      'No gold labels were copied into the prediction file.\n',
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  process.stderr.write((error instanceof Error ? error.message : String(error)) + '\n');
  process.exitCode = 1;
});
