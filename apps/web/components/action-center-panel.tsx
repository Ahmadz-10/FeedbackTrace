'use client';

import type { Language } from '@/lib/i18n';
import type { ActionCenterAiSummary, ActionCenterItem } from '@/types/action-center';

export type ActionCenterData = {
  generatedAt: string;
  statistics: {
    totalBatches: number;
    totalFeedback: number;
    analyzedFeedback: number;
    skippedFeedback: number;
    failedFeedback: number;
    totalFindings: number;
    pendingReview: number;
    actionCandidates: number;
    minorityFindings: number;
    activeBatches: number;
  };
  topThemes: Array<{ aspectCode: string; count: number }>;
  summary: string;
  items: ActionCenterItem[];
};

function text(language: Language, en: string, id: string) {
  return language === 'id' ? id : en;
}

function decisionLabel(decision: ActionCenterItem['decision'], language: Language) {
  const labels: Record<ActionCenterItem['decision'], [string, string]> = {
    staff_review: ['Staff review', 'Tinjauan staf'],
    minority_review: ['Protect minority finding', 'Lindungi temuan minoritas'],
    follow_up: ['Follow-up assessment', 'Evaluasi lanjutan'],
    monitor: ['Monitor', 'Pantau'],
  };
  return labels[decision][language === 'id' ? 1 : 0];
}

function decisionClass(decision: ActionCenterItem['decision']) {
  return decision === 'staff_review' || decision === 'minority_review' ? 'warning'
    : decision === 'follow_up' ? 'info' : 'neutral';
}

export function ActionCenterPanel({
  data,
  summary,
  loading,
  onGenerateSummary,
  onOpenFinding,
  language,
}: {
  data: ActionCenterData | null;
  summary: ActionCenterAiSummary | null;
  loading: boolean;
  onGenerateSummary: () => void;
  onOpenFinding: (finding: ActionCenterItem) => void;
  language: Language;
}) {
  if (!data) {
    return <section className="panel action-center">
      <header><h2>{text(language, 'AI Feedback Summary & Action Center', 'Rangkuman Feedback AI & Pusat Tindak Lanjut')}</h2></header>
      <div className="panel-content"><p className="muted">{text(language, 'Loading whole-workspace feedback insights…', 'Memuat rangkuman seluruh feedback…')}</p></div>
    </section>;
  }

  const stats = data.statistics;
  return <section className="panel action-center">
    <header className="action-center-title">
      <div>
        <p className="eyebrow">{text(language, 'STUDENT 2 · FEEDBACK INTELLIGENCE', 'STUDENT 2 · INTELIJEN FEEDBACK')}</p>
        <h2>{text(language, 'AI Feedback Summary & Action Center', 'Rangkuman Feedback AI & Pusat Tindak Lanjut')}</h2>
        <p className="muted">{text(language, 'A whole-workspace view of the imported feedback archive, not only the currently visible findings page.', 'Ringkasan seluruh arsip feedback yang diimpor, bukan hanya temuan pada halaman yang sedang dibuka.')}</p>
      </div>
      <button className="primary" onClick={onGenerateSummary} disabled={loading || stats.totalFeedback === 0}>
        {loading
          ? text(language, 'Generating…', 'Membuat rangkuman…')
          : summary
            ? text(language, 'Regenerate AI summary', 'Buat ulang rangkuman AI')
            : text(language, 'Generate AI summary', 'Buat rangkuman AI')}
      </button>
    </header>

    <div className="action-center-stats">
      <div><span>{text(language, 'Feedback', 'Feedback')}</span><b>{stats.totalFeedback.toLocaleString()}</b></div>
      <div><span>{text(language, 'Findings', 'Temuan')}</span><b>{stats.totalFindings.toLocaleString()}</b></div>
      <div><span>{text(language, 'Need attention', 'Perlu perhatian')}</span><b>{stats.actionCandidates.toLocaleString()}</b></div>
      <div><span>{text(language, 'Minority findings', 'Temuan minoritas')}</span><b>{stats.minorityFindings.toLocaleString()}</b></div>
    </div>

    <div className="action-center-summary">
      <div className="action-center-summary-heading">
        <div>
          <p className="eyebrow">{summary ? text(language, 'AI-GENERATED SYNTHESIS', 'SINTESIS YANG DIBUAT AI') : text(language, 'ARCHIVE SUMMARY', 'RANGKUMAN ARSIP')}</p>
          <h3>{text(language, 'What are students telling us?', 'Apa yang disampaikan mahasiswa?')}</h3>
        </div>
        {summary && <span className="status approved">{summary.modelId}</span>}
      </div>
      <p>{summary?.overallSummary ?? data.summary}</p>
      {summary?.keyThemes?.length ? <div className="action-center-themes">
        {summary.keyThemes.map((theme, index) => <article key={theme.label + index}>
          <b>{theme.label}</b><p>{theme.observation}</p>
          {theme.findingCodes.length > 0 && <small>{text(language, 'Evidence-linked findings', 'Temuan terkait bukti')}: {theme.findingCodes.join(', ')}</small>}
        </article>)}
      </div> : <div className="action-center-themes">
        {data.topThemes.map((theme) => <span className="action-theme-chip" key={theme.aspectCode}>
          {theme.aspectCode.replaceAll('_', ' ')} <b>{theme.count}</b>
        </span>)}
      </div>}
      {summary?.caveats?.length ? <ul className="action-caveats">{summary.caveats.map((item, index) => <li key={index}>{item}</li>)}</ul> : null}
      <small className="muted">{text(language, 'Counts cover the whole archive. AI synthesis is generated on request and uses aggregated findings and validated evidence excerpts; review the source findings before acting.', 'Jumlah mencakup seluruh arsip. Sintesis AI dibuat saat diminta dan menggunakan temuan agregat serta kutipan bukti tervalidasi; periksa temuan sumber sebelum mengambil tindakan.')}</small>
    </div>

    {summary?.recommendedActions?.length ? <div className="action-ai-recommendations">
      <h3>{text(language, 'AI suggested next steps', 'Saran tindak lanjut dari AI')}</h3>
      {summary.recommendedActions.map((action, index) => <article key={action.findingCode + index}>
        <div className="action-item-heading"><b>{action.findingCode}</b><span className={'action-tag ' + action.priority}>{action.priority.toUpperCase()}</span></div>
        <p>{action.rationale}</p>
        <ol>{action.steps.map((step, stepIndex) => <li key={stepIndex}>{step}</li>)}</ol>
        <small>{text(language, 'Action type', 'Jenis tindak lanjut')}: {action.actionType.replaceAll('_', ' ')}</small>
      </article>)}
    </div> : null}

    <div className="action-center-items-heading">
      <div><h3>{text(language, 'Feedback that may need follow-up', 'Feedback yang mungkin memerlukan tindak lanjut')}</h3>
        <p className="muted">{text(language, 'Review the reason, source evidence, and suggested next steps for each finding.', 'Periksa alasan, bukti sumber, dan saran langkah berikutnya untuk setiap temuan.')}</p>
      </div>
      <span className="status pending">{data.items.length} {text(language, 'shown', 'ditampilkan')}</span>
    </div>
    {data.items.length ? <div className="action-item-list">
      {data.items.map((item) => <article className="action-item-card" key={item.findingCode}>
        <div className="action-item-heading">
          <div><b>{item.issueTitle}</b><small>{item.findingCode} · {item.batch?.title || item.batch?.batchCode || text(language, 'Batch unavailable', 'Batch tidak tersedia')}</small></div>
          <span className={'action-tag ' + decisionClass(item.decision)}>{decisionLabel(item.decision, language)}</span>
        </div>
        <p>{item.issueSummary}</p>
        <div className="action-item-meta">
          <span>{text(language, 'Supporting feedback', 'Feedback pendukung')}: <b>{item.uniqueFeedbackCount}</b></span>
          <span>{text(language, 'Aspect', 'Aspek')}: <b>{item.aspectCode.replaceAll('_', ' ')}</b></span>
          {item.minorityFinding && <span className="action-minority-label">{text(language, 'Minority protected', 'Temuan minoritas dipertahankan')}</span>}
          {item.minorityViewCount > 0 && <span>{text(language, 'Dissenting views', 'Pandangan berbeda')}: <b>{item.minorityViewCount}</b></span>}
        </div>
        <div className="action-rationale"><b>{text(language, 'Why it needs attention', 'Mengapa perlu diperhatikan')}</b><p>{item.rationale}</p></div>
        {item.evidenceQuotes.length > 0 && <div className="action-evidence">
          <b>{text(language, 'Validated source evidence', 'Bukti sumber tervalidasi')}</b>
          {item.evidenceQuotes.slice(0, 2).map((quote, index) => <blockquote key={index}>“{quote}”</blockquote>)}
        </div>}
        <div className="action-suggestions"><b>{text(language, 'Suggested next steps', 'Saran langkah berikutnya')}</b>
          <ol>{item.suggestedActions.map((action, index) => <li key={index}>{action}</li>)}</ol>
        </div>
        <button className="link-button" onClick={() => onOpenFinding(item)}>{text(language, 'Open finding and review source feedback', 'Buka temuan dan periksa feedback sumber')} →</button>
      </article>)}
    </div> : <p className="empty-chart">{text(language, 'No findings need attention yet. Imported and analyzed batches will appear here.', 'Belum ada temuan yang perlu diperhatikan. Batch yang telah diimpor dan dianalisis akan tampil di sini.')}</p>}
  </section>;
}
