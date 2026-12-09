import type { AnalyzedMention } from './student-feedback-intelligence-analysis.service.js';

export interface ConsolidationInput {
  recordId: number;
  feedbackId: string;
  mention: AnalyzedMention;
}

function aspectIdentity(mention: AnalyzedMention): string {
  const proposedLabel = mention.isProposedAspect
    ? (mention.proposedAspectLabel ?? '').normalize('NFC').trim().toLocaleLowerCase('id')
    : null;
  return JSON.stringify([mention.aspectCode, proposedLabel]);
}

/**
 * Groups only evidence-backed mentions. Group identity is deterministic and
 * includes aspect identity, proposed label, reason type, and reason category.
 */
export function groupVerifiedMentions(items: readonly ConsolidationInput[]): ConsolidationInput[][] {
  const groups = new Map<string, ConsolidationInput[]>();

  for (const item of items) {
    if (!item.mention.evidence.some((evidence) => evidence.status === 'valid')) continue;
    const key = JSON.stringify([
      aspectIdentity(item.mention),
      item.mention.reasonType,
      item.mention.reasonCategory,
    ]);
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }

  return [...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, group]) => [...group].sort((left, right) =>
      left.recordId - right.recordId || left.feedbackId.localeCompare(right.feedbackId),
    ));
}
