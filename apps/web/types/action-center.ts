export type ActionCenterDecision = 'staff_review' | 'minority_review' | 'follow_up' | 'monitor';

export type ActionCenterItem = {
  findingCode: string;
  issueTitle: string;
  issueSummary: string;
  aspectCode: string;
  reasonCategory: string;
  findingType: string;
  reviewStatus: string;
  uniqueFeedbackCount: number;
  mentionCount: number;
  sentimentDistribution: Record<string, number>;
  batch: { batchCode: string; title: string | null } | null;
  minorityFinding: boolean;
  minorityViewCount: number;
  sourceFeedbackIds: string[];
  evidenceQuotes: string[];
  decision: ActionCenterDecision;
  rationale: string;
  suggestedActions: string[];
};

export type ActionCenterAiSummary = {
  overallSummary: string;
  keyThemes: Array<{ label: string; observation: string; findingCodes: string[] }>;
  recommendedActions: Array<{
    findingCode: string;
    priority: 'high' | 'medium' | 'low';
    rationale: string;
    steps: string[];
    actionType: 'staff_review' | 'follow_up_survey' | 'operational_review' | 'monitor';
  }>;
  caveats: string[];
  modelId: string;
  promptVersion: string;
  generatedAt: string;
};
