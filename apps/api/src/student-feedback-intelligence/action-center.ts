import { z } from 'zod';

export type ActionCenterDecision = 'staff_review' | 'minority_review' | 'follow_up' | 'monitor';

type EvidenceInput = { quote: string; status: string };
type MentionInput = { aspectCode: string; evidence?: EvidenceInput[] };
type FeedbackLinkInput = {
  feedbackRecord: {
    feedbackId: string;
    analysis?: { aspectMentions?: MentionInput[] } | null;
  };
};

export type ActionCenterFindingInput = {
  findingCode: string;
  issueTitle: string;
  issueSummary: string;
  aspectCode: string;
  reasonCategory: string;
  findingType: string;
  reviewStatus: string;
  uniqueFeedbackCount: number;
  mentionCount: number;
  sentimentDistribution: unknown;
  minorityViews: unknown;
  singleFeedbackSupport: boolean;
  batch?: { batchCode: string; title: string | null } | null;
  feedbackLinks?: FeedbackLinkInput[];
};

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

function recordCount(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, number] =>
      typeof entry[1] === 'number' && Number.isFinite(entry[1]),
    ),
  );
}

function actionSuggestions(finding: ActionCenterFindingInput, decision: ActionCenterDecision): string[] {
  const topic = [finding.aspectCode, finding.reasonCategory, finding.issueTitle, finding.issueSummary]
    .join(' ').toLocaleLowerCase('id');
  const actions: string[] = [];

  if (/aksesibil|accessibil|disabil|difabel|akses fisik|ramp|lift/.test(topic)) {
    actions.push('Verifikasi lokasi dan kondisi akses fasilitas secara langsung dengan pengelola terkait.');
    actions.push('Catat hambatan yang ditemukan dan tentukan perbaikan akses yang dapat dilakukan.');
  } else if (/wifi|wi-fi|internet|jaringan|network|portal|sistem akademik|academic system|teknologi/.test(topic)) {
    actions.push('Periksa log layanan, cakupan gangguan, dan waktu kejadian bersama pengelola teknologi.');
    actions.push('Dokumentasikan penyebab yang telah terverifikasi serta status pemulihan layanan.');
  } else if (/fasilitas|facility|ruang|kelas|laboratorium|laboratory|kebersihan|clean/.test(topic)) {
    actions.push('Jadwalkan pemeriksaan kondisi fasilitas pada lokasi yang disebutkan dalam bukti.');
    actions.push('Catat kebutuhan pemeliharaan, penanggung jawab, dan target pemeriksaan ulang.');
  } else if (/administr|pelayanan|layanan|service|waktu tunggu|antrian|antrean|queue/.test(topic)) {
    actions.push('Petakan tahapan layanan yang dikeluhkan dan ukur waktu penyelesaiannya.');
    actions.push('Konfirmasi hambatan proses dengan unit layanan sebelum menetapkan perubahan prosedur.');
  } else {
    actions.push('Periksa komentar sumber dan bukti pendukung bersama unit yang relevan sebelum menetapkan penyebab.');
    actions.push('Tentukan apakah temuan memerlukan pertanyaan lanjutan, pemeriksaan operasional, atau pemantauan.');
  }

  if (decision === 'staff_review') {
    actions.unshift('Tinjau bukti dan ringkasan temuan, lalu setujui, revisi, atau tolak temuan sebelum menjadi keputusan QA.');
  } else if (decision === 'minority_review') {
    actions.unshift('Pertahankan sebagai temuan tersendiri; jangan mengesampingkannya hanya karena jumlah pelapor sedikit.');
    actions.push('Verifikasi konteks dan potensi dampaknya secara proporsional; satu laporan bukan bukti bahwa masalah berlaku luas.');
  } else if (decision === 'follow_up') {
    actions.unshift('Periksa kecukupan informasi. Gunakan Form 2 bila konteks, frekuensi, penyebab, atau dampak masih belum jelas.');
  }

  return [...new Set(actions)].slice(0, 4);
}

export function buildActionCenterItems(findings: ActionCenterFindingInput[]): ActionCenterItem[] {
  return findings.map((finding) => {
    const minorityViews = Array.isArray(finding.minorityViews) ? finding.minorityViews : [];
    const minorityFinding = finding.singleFeedbackSupport || finding.uniqueFeedbackCount <= 2;
    const serviceIssue = finding.findingType === 'service_weakness' || finding.findingType === 'mixed';
    const decision: ActionCenterDecision = finding.reviewStatus === 'pending_review'
      ? 'staff_review'
      : minorityFinding
        ? 'minority_review'
        : serviceIssue
          ? 'follow_up'
          : 'monitor';
    const feedbackLinks = finding.feedbackLinks ?? [];
    const evidenceQuotes = [...new Set(feedbackLinks.flatMap((link) =>
      (link.feedbackRecord.analysis?.aspectMentions ?? [])
        .filter((mention) => mention.aspectCode === finding.aspectCode)
        .flatMap((mention) => (mention.evidence ?? [])
          .filter((evidence) => evidence.status === 'valid')
          .map((evidence) => evidence.quote.trim())
          .filter(Boolean)),
    ))].slice(0, 3);
    const rationale = decision === 'staff_review'
      ? 'Temuan masih menunggu persetujuan staf. Bukti perlu diperiksa sebelum rekomendasi ditetapkan.'
      : decision === 'minority_review'
        ? 'Temuan didukung oleh sedikit feedback atau ditandai sebagai dukungan tunggal. Temuan dipertahankan untuk verifikasi, bukan dianggap terbukti luas.'
        : decision === 'follow_up'
          ? 'Temuan diklasifikasikan sebagai kelemahan layanan atau temuan campuran. Staf perlu memeriksa kecukupan informasi dan menentukan apakah Form 2 atau pemeriksaan operasional diperlukan.'
          : 'Temuan tetap tersedia untuk pemantauan dan evaluasi berkala.';
    return {
      findingCode: finding.findingCode,
      issueTitle: finding.issueTitle,
      issueSummary: finding.issueSummary,
      aspectCode: finding.aspectCode,
      reasonCategory: finding.reasonCategory,
      findingType: finding.findingType,
      reviewStatus: finding.reviewStatus,
      uniqueFeedbackCount: finding.uniqueFeedbackCount,
      mentionCount: finding.mentionCount,
      sentimentDistribution: recordCount(finding.sentimentDistribution),
      batch: finding.batch ?? null,
      minorityFinding,
      minorityViewCount: minorityViews.length,
      sourceFeedbackIds: [...new Set(feedbackLinks.map((link) => link.feedbackRecord.feedbackId))],
      evidenceQuotes,
      decision,
      rationale,
      suggestedActions: actionSuggestions(finding, decision),
    };
  });
}

export function buildActionCenterNarrative(input: {
  totalBatches: number;
  totalFeedback: number;
  totalFindings: number;
  actionCandidates: number;
  minorityFindings: number;
  themes: Array<{ aspectCode: string; count: number }>;
}): string {
  if (!input.totalFeedback) {
    return 'Belum ada feedback yang diimpor. Impor batch feedback untuk mulai membangun ringkasan dan rekomendasi QA.';
  }
  const themes = input.themes.slice(0, 3).map((item) => item.aspectCode.replaceAll('_', ' '));
  const themeSentence = themes.length
    ? 'Tema yang paling banyak muncul adalah ' + themes.join(', ') + '.'
    : 'Belum ada tema aspek yang dapat dirangkum.';
  return 'Sistem telah menerima ' + input.totalFeedback.toLocaleString('id-ID') +
    ' feedback dari ' + input.totalBatches.toLocaleString('id-ID') + ' batch dan membentuk ' +
    input.totalFindings.toLocaleString('id-ID') + ' kelompok temuan. ' + themeSentence +
    ' Terdapat ' + input.actionCandidates.toLocaleString('id-ID') +
    ' temuan kelemahan atau campuran yang perlu diperiksa lebih lanjut, serta ' +
    input.minorityFindings.toLocaleString('id-ID') +
    ' temuan dengan dukungan satu hingga dua feedback yang tetap dipertahankan untuk pemeriksaan.';
}

export const actionCenterAiSummarySchema = z.object({
  overallSummary: z.string().trim().min(20).max(1800),
  keyThemes: z.array(z.object({
    label: z.string().trim().min(1).max(120),
    observation: z.string().trim().min(1).max(500),
    findingCodes: z.array(z.string().trim().min(1).max(100)).max(10),
  })).max(5),
  recommendedActions: z.array(z.object({
    findingCode: z.string().trim().min(1).max(100),
    priority: z.enum(['high', 'medium', 'low']),
    rationale: z.string().trim().min(1).max(500),
    steps: z.array(z.string().trim().min(1).max(300)).min(1).max(4),
    actionType: z.enum(['staff_review', 'follow_up_survey', 'operational_review', 'monitor']),
  })).max(10),
  caveats: z.array(z.string().trim().min(1).max(400)).max(5),
});
export type ActionCenterAiSummary = z.infer<typeof actionCenterAiSummarySchema>;
