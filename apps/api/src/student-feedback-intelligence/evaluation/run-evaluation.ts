import { readFile, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import { ASPECT_TAXONOMY } from '@feedbacktrace/contracts';
import { classificationMetrics } from './metrics.js';
import { keywordAspectBaseline } from './keyword-aspect-baseline.js';
import { TfidfLogisticRegression } from './tfidf-sentiment-baseline.js';
import { evaluateStudentFeedbackIntelligencePipeline } from './pipeline-evaluation.js';

const sentimentSchema = z.enum(['positive', 'negative', 'neutral', 'mixed']);

const diagnosticAnnotationSchema = z.object({
  status: z.enum(['stated', 'not_stated']),
  value: z.string().nullable().optional(),
  evidence_quote: z.string().nullable().optional(),
}).superRefine((value, ctx) => {
  if (value.status === 'stated' && !value.value?.trim()) {
    ctx.addIssue({ code: 'custom', message: 'A stated diagnostic requires a non-empty value.' });
  }
  if (value.status === 'not_stated' && (value.value?.trim() || value.evidence_quote?.trim())) {
    ctx.addIssue({ code: 'custom', message: 'A not_stated diagnostic must not contain a value or evidence quote.' });
  }
});
const diagnosticFindingsSchema = z.object({
  condition: diagnosticAnnotationSchema.optional(),
  frequency: diagnosticAnnotationSchema.optional(),
  impact: diagnosticAnnotationSchema.optional(),
  reason: diagnosticAnnotationSchema.optional(),
  resolution_status: diagnosticAnnotationSchema.optional(),
});
const relationshipAnnotationSchema = z.object({
  type: z.enum(['confirmed', 'expanded', 'contradicted', 'resolved', 'not_confirmed', 'new']),
  explanation: z.string().optional(),
  evidence_quote: z.string().nullable().optional(),
});
const rowSchema = z.object({
  feedback_id: z.string().trim().min(1).max(100),
  text: z.string().trim().min(1).max(20000),
  sentiment: sentimentSchema.nullable().optional(),
  aspects: z.array(z.string().trim().min(1)),
  reason_categories: z.array(z.string().trim().min(1)).optional(),
  evidence_quotes: z.array(z.string().max(1000)).optional(),
  evidence: z.array(z.object({
    quote: z.string().max(1000),
    start_char: z.number().int().nonnegative().nullable().optional(),
    end_char: z.number().int().nonnegative().nullable().optional(),
  })).optional(),
  finding_group_id: z.string().min(1).nullable().optional(),
  finding_group_ids: z.array(z.string().min(1)).optional(),
  expected_reference_feedback_ids: z.array(z.string().min(1)).optional(),
  reference_feedback_ids: z.array(z.string().min(1)).optional(),
  single_feedback_support: z.boolean().optional(),
  minority_feedback_ids: z.array(z.string().min(1)).optional(),
  diagnostic_findings: diagnosticFindingsSchema.optional(),
  finding_relationship: relationshipAnnotationSchema.nullable().optional(),
});

export type LabeledFeedback = z.infer<typeof rowSchema>;

export function evaluateStudentFeedbackIntelligenceBaselines(trainingRows: LabeledFeedback[], testRows: LabeledFeedback[]) {
  if (!trainingRows.length || !testRows.length) {
    throw new Error('Both training and test datasets must contain at least one labeled record.');
  }

  if (trainingRows.some((row) => !row.sentiment)) {
    throw new Error('TF-IDF sentiment baseline requires a sentiment label on every training row.');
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
    trainingRows.map((row) => row.sentiment!),
  );
  const sentimentTestRows = testRows.filter((row) => row.sentiment !== undefined && row.sentiment !== null);
  const sentiment = sentimentTestRows.length
    ? classificationMetrics(
        sentimentTestRows.map((row) => row.sentiment!),
        sentimentModel.predictMany(sentimentTestRows.map((row) => row.text)),
        ['positive', 'negative', 'neutral', 'mixed'],
      )
    : null;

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
    sentiment: sentiment ? {
      accuracy: sentiment.accuracy,
      macroPrecision: sentiment.macroPrecision,
      macroRecall: sentiment.macroRecall,
      macroF1: sentiment.macroF1,
      microF1: sentiment.microF1,
      labels: sentiment.labels,
      confusionMatrix: sentiment.confusionMatrix,
      perClass: sentiment.perClass,
    } : null,
    keywordAspect: {
      exactMatchRate: exactAspectMatch / testRows.length,
      macroF1: perAspect.reduce((sum, item) => sum + item.f1, 0) / perAspect.length,
      perAspect,
    },
  };
}

export function validateFollowUpGoldAnnotations(rows: LabeledFeedback[], datasetLabel = 'Gold'): void {
  for (const row of rows) {
    for (const [dimension, value] of Object.entries(row.diagnostic_findings ?? {})) {
      if (!value) continue;
      if (value.status === 'stated' && (!value.value?.trim() || !value.evidence_quote?.trim())) {
        throw new Error(datasetLabel + ' follow-up annotation for ' + row.feedback_id + '.' + dimension +
          ' is stated but is missing its value or exact evidence_quote.');
      }
      if (value.status === 'not_stated' && (value.value?.trim() || value.evidence_quote?.trim())) {
        throw new Error(datasetLabel + ' follow-up annotation for ' + row.feedback_id + '.' + dimension +
          ' is not_stated but contains a value or evidence_quote.');
      }
    }
    const relationship = row.finding_relationship;
    if (relationship && relationship.type !== 'not_confirmed' && !relationship.evidence_quote?.trim()) {
      throw new Error(datasetLabel + ' finding relationship for ' + row.feedback_id +
        ' requires an exact evidence_quote unless its type is not_confirmed.');
    }
  }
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
  const predictionsPath = argumentValue(args, '--predictions');
  if (!trainPath || !testPath) {
    throw new Error('Usage: npm run evaluate:student-feedback-intelligence -- --train <train.jsonl> --test <test.jsonl> [--predictions <predictions.jsonl>] [--out <report.json>]');
  }

  const [trainingRows, testRows] = await Promise.all([readJsonl(trainPath), readJsonl(testPath)]);
  validateFollowUpGoldAnnotations(testRows, 'Gold test dataset');
  const predictions = predictionsPath ? await readJsonl(predictionsPath) : null;
  const report = {
    evaluatedAt: new Date().toISOString(),
    trainingFile: trainPath,
    testFile: testPath,
    ...(predictionsPath ? { predictionsFile: predictionsPath } : {}),
    ...evaluateStudentFeedbackIntelligenceBaselines(trainingRows, testRows),
    ...(predictions ? { pipeline: evaluateStudentFeedbackIntelligencePipeline(testRows, predictions) } : {}),
  };
  const json = JSON.stringify(report, null, 2);
  if (outputPath) {
    await writeFile(outputPath, json + '\n', 'utf8');
    process.stdout.write('Student 2 evaluation report written to ' + outputPath + '\n');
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
