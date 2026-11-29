import { readFile, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import { ASPECT_TAXONOMY } from '@feedbacktrace/contracts';
import { classificationMetrics } from './metrics.js';
import { keywordAspectBaseline } from './keyword-aspect-baseline.js';
import { TfidfLogisticRegression } from './tfidf-sentiment-baseline.js';

const sentimentSchema = z.enum(['positive', 'negative', 'neutral', 'mixed']);
const rowSchema = z.object({
  feedback_id: z.string().trim().min(1).max(100),
  text: z.string().trim().min(1).max(20000),
  sentiment: sentimentSchema,
  aspects: z.array(z.string().trim().min(1)),
});

export type LabeledFeedback = z.infer<typeof rowSchema>;

export function evaluateTaskABaselines(trainingRows: LabeledFeedback[], testRows: LabeledFeedback[]) {
  if (!trainingRows.length || !testRows.length) {
    throw new Error('Both training and test datasets must contain at least one labeled record.');
  }

  const trainingIds = new Set(trainingRows.map((row) => row.feedback_id));
  const overlap = testRows.some((row) => trainingIds.has(row.feedback_id));
  if (overlap) throw new Error('Training and test sets must not contain the same feedback_id.');

  const allowedAspects = new Set<string>(ASPECT_TAXONOMY.map((aspect) => aspect.code));
  for (const row of [...trainingRows, ...testRows]) {
    const unknown = row.aspects.filter((aspect) => !allowedAspects.has(aspect));
    if (unknown.length) {
      throw new Error('Unknown aspect code in ' + row.feedback_id + ': ' + unknown.join(', '));
    }
  }

  const sentimentModel = new TfidfLogisticRegression().fit(
    trainingRows.map((row) => row.text),
    trainingRows.map((row) => row.sentiment),
  );
  const sentiment = classificationMetrics(
    testRows.map((row) => row.sentiment),
    sentimentModel.predictMany(testRows.map((row) => row.text)),
    ['positive', 'negative', 'neutral', 'mixed'],
  );

  const perAspect = ASPECT_TAXONOMY.map((aspect) => {
    const expected = testRows.map((row) => row.aspects.includes(aspect.code) ? 'present' : 'absent');
    const predicted = testRows.map((row) => keywordAspectBaseline(row.text).includes(aspect.code) ? 'present' : 'absent');
    const result = classificationMetrics(expected, predicted, ['absent', 'present']);
    return {
      aspectCode: aspect.code,
      name: aspect.name,
      precision: result.perClass.find((item) => item.label === 'present')?.precision ?? 0,
      recall: result.perClass.find((item) => item.label === 'present')?.recall ?? 0,
      f1: result.perClass.find((item) => item.label === 'present')?.f1 ?? 0,
      support: result.perClass.find((item) => item.label === 'present')?.support ?? 0,
    };
  });
  const exactAspectMatch = testRows.reduce((correct, row, index) => {
    const expected = [...new Set(row.aspects)].sort();
    const predicted = keywordAspectBaseline(row.text).sort();
    return correct + (JSON.stringify(expected) === JSON.stringify(predicted) ? 1 : 0);
  }, 0);

  return {
    schemaVersion: '1.0',
    trainingRecords: trainingRows.length,
    testRecords: testRows.length,
    sentiment: {
      accuracy: sentiment.accuracy,
      macroPrecision: sentiment.macroPrecision,
      macroRecall: sentiment.macroRecall,
      macroF1: sentiment.macroF1,
      microF1: sentiment.microF1,
      labels: sentiment.labels,
      confusionMatrix: sentiment.confusionMatrix,
      perClass: sentiment.perClass,
    },
    keywordAspect: {
      exactMatchRate: exactAspectMatch / testRows.length,
      macroF1: perAspect.reduce((sum, item) => sum + item.f1, 0) / perAspect.length,
      perAspect,
    },
  };
}

async function readJsonl(path: string): Promise<LabeledFeedback[]> {
  const content = await readFile(path, 'utf8');
  const lines = content.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) throw new Error('Dataset file is empty: ' + path);

  return lines.map((line, index) => {
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      throw new Error('Invalid JSON on line ' + (index + 1) + ' of ' + path + '.');
    }
    const parsed = rowSchema.safeParse(value);
    if (!parsed.success) throw new Error('Invalid labeled feedback schema on line ' + (index + 1) + ' of ' + path + '.');
    return parsed.data;
  });
}

function argumentValue(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

async function main() {
  const args = process.argv.slice(2);
  const trainPath = argumentValue(args, '--train');
  const testPath = argumentValue(args, '--test');
  const outputPath = argumentValue(args, '--out');
  if (!trainPath || !testPath) {
    throw new Error('Usage: npm run evaluate:task-a -- --train <train.jsonl> --test <test.jsonl> [--out <report.json>]');
  }

  const [trainingRows, testRows] = await Promise.all([readJsonl(trainPath), readJsonl(testPath)]);
  const report = {
    evaluatedAt: new Date().toISOString(),
    trainingFile: trainPath,
    testFile: testPath,
    ...evaluateTaskABaselines(trainingRows, testRows),
  };
  const json = JSON.stringify(report, null, 2);
  if (outputPath) {
    await writeFile(outputPath, json + '\n', 'utf8');
    process.stdout.write('Task A evaluation report written to ' + outputPath + '\n');
  } else {
    process.stdout.write(json + '\n');
  }
}

if (process.argv[1]?.endsWith('run-evaluation.ts')) {
  main().catch((error: unknown) => {
    process.stderr.write((error instanceof Error ? error.message : String(error)) + '\n');
    process.exitCode = 1;
  });
}
