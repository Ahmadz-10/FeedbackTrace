import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { GroqService } from '../shared/groq.service.js';
import { ASPECT_TAXONOMY, REASON_CATEGORIES } from '@feedbacktrace/contracts';
import { containsRedactedSensitiveText, redactSensitiveText } from './privacy-filter.js';
import { validateEvidenceQuotes } from './evidence-validator.js';
import { buildTaskAExtractionPrompt, TASK_A_PROMPT_FINGERPRINT } from './prompts/extraction-v2.js';

const extractionSchema = z.object({
  mentions: z.array(z.object({
    aspect_code: z.string().trim().min(1).max(80),
    aspect_label: z.string().trim().min(1).max(255).optional(),
    sentiment: z.enum(['positive', 'negative', 'neutral', 'mixed']),
    sentiment_strength: z.enum(['low', 'medium', 'high']).optional(),
    reason_type: z.enum(['satisfaction_driver', 'dissatisfaction_driver', 'neutral_observation']),
    reason_category: z.string().trim().min(1).max(80),
    reason_description: z.string().trim().max(1000).optional(),
    evidence_quotes: z.array(z.string().min(1).max(1000)).max(3).default([]),
  }).strict()).max(10),
}).strict();

export interface AnalyzedMention {
  aspectCode: string;
  proposedAspectLabel?: string;
  isProposedAspect: boolean;
  sentiment: 'positive' | 'negative' | 'neutral' | 'mixed';
  sentimentStrength?: 'low' | 'medium' | 'high';
  reasonType: 'satisfaction_driver' | 'dissatisfaction_driver' | 'neutral_observation';
  reasonCategory: string;
  reasonDescription?: string;
  evidence: Array<{ quote: string; startChar: number | null; endChar: number | null; status: 'valid' | 'invalid' }>;
}

@Injectable()
export class TaskAAnalysisService {
  constructor(private readonly groq: GroqService) {}

  async analyzeComment(commentText: string, options: { allowProposedAspects: boolean; maxAspects: number; languageHint?: string }) {
    if (!commentText.trim()) {
      return { mentions: [], qualityFlags: ['empty_comment'], modelId: this.groq.model };
    }

    const safeText = redactSensitiveText(commentText);
    const safeLanguageHint = (options.languageHint ?? 'auto').slice(0, 20);
    const maxAspects = Math.min(10, Math.max(1, Math.trunc(options.maxAspects || 5)));
    const system = buildTaskAExtractionPrompt({
      maxAspects,
      allowProposedAspects: options.allowProposedAspects,
    });
    const user = JSON.stringify({
      comment: safeText,
      languageHint: safeLanguageHint,
      maxAspects,
      allowProposedAspects: options.allowProposedAspects,
    });
    const response = await this.groq.completeJson(system, user);
    if (typeof response.content !== 'string' || !response.content.trim()) {
      throw new Error('LLM response was empty.');
    }
    let raw: unknown;
    try {
      raw = JSON.parse(response.content);
    } catch {
      throw new Error('LLM response was not valid JSON.');
    }
    const parsed = extractionSchema.safeParse(raw);
    if (!parsed.success) throw new Error('LLM response did not match Task A schema.');

    const aspectSet = new Set<string>(ASPECT_TAXONOMY.map((x) => x.code));
    const reasonSet = new Set<string>(REASON_CATEGORIES);
    const mentions: AnalyzedMention[] = [];
    const qualityFlags = new Set<string>();
    if (containsRedactedSensitiveText(commentText)) qualityFlags.add('sensitive_data_redacted');

    const cappedMentions = parsed.data.mentions.slice(maxAspects);
    if (cappedMentions.length) qualityFlags.add('max_aspects_reached');
    let unsupportedAspectCount = 0;

    for (const item of parsed.data.mentions.slice(0, maxAspects)) {
      const known = aspectSet.has(item.aspect_code);
      if (!known && !options.allowProposedAspects) {
        unsupportedAspectCount++;
        continue;
      }

      const proposed = !known;
      if (proposed) qualityFlags.add('proposed_aspect_detected');
      if (proposed && !item.aspect_label?.trim()) qualityFlags.add('proposed_aspect_label_missing');
      const category = reasonSet.has(item.reason_category) ? item.reason_category : 'other_reason';
      if (!reasonSet.has(item.reason_category)) qualityFlags.add('unknown_reason_category');

      const expectedReasonType = item.sentiment === 'positive'
        ? 'satisfaction_driver'
        : item.sentiment === 'negative'
          ? 'dissatisfaction_driver'
          : item.sentiment === 'neutral'
            ? 'neutral_observation'
            : null;
      if (expectedReasonType && item.reason_type !== expectedReasonType) {
        qualityFlags.add('reason_sentiment_mismatch');
      }

      // Validate model quotes against both the outbound text and the original source.
      // Offsets always refer to the original comment, never to model-supplied indices.
      const evidence = validateEvidenceQuotes(commentText, [...new Set(item.evidence_quotes)], safeText);
      if (evidence.some((entry) => entry.status === 'invalid')) qualityFlags.add('invalid_evidence');

      if (!evidence.length) qualityFlags.add('missing_evidence');
      const safeDescription = item.reason_description
        ? redactSensitiveText(item.reason_description).slice(0, 1000)
        : undefined;
      const safeAspectLabel = proposed
        ? redactSensitiveText(item.aspect_label ?? item.aspect_code).slice(0, 255)
        : undefined;

      mentions.push({
        aspectCode: proposed ? 'other' : item.aspect_code,
        proposedAspectLabel: safeAspectLabel,
        isProposedAspect: proposed,
        sentiment: item.sentiment,
        sentimentStrength: item.sentiment_strength,
        reasonType: item.reason_type,
        reasonCategory: category,
        reasonDescription: safeDescription,
        evidence,
      });
    }

    if (unsupportedAspectCount > 0) qualityFlags.add('unsupported_aspect_dropped');
    return { mentions, qualityFlags: [...qualityFlags], modelId: response.modelId || this.groq.model, promptFingerprint: TASK_A_PROMPT_FINGERPRINT };
  }
}
