'use client';

import type { Language } from '@/lib/i18n';
import type { ActionCenterAiSummary, ActionCenterItem } from '@/types/action-center';
import { Panel, Stat } from '@/components/student-feedback-intelligence-workspace';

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
  sentimentDistribution: Array<{ sentiment: string; count: number }>;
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
    return <Panel title={text(language, 'AI Feedback Summary & Action Center', 'Rangkuman Feedback AI & Pusat Tindak Lanjut')}>
      <p className="muted">{text(language, 'Loading whole-workspace feedback insights…', 'Memuat rangkuman seluruh feedback…')}</p>
    </Panel>;
  }

  const stats = data.statistics;
  const awaitingAnalysis = Math.max(0, stats.totalFeedback - stats.analyzedFeedback - stats.skippedFeedback - stats.failedFeedback);
  const analysisPercent = stats.totalFeedback
    ? Math.round((stats.analyzedFeedback + stats.skippedFeedback + stats.failedFeedback) / stats.totalFeedback * 100)
    : 0;

  return <>
    <Panel title={text(language, 'AI Feedback Summary & Action Center', 'Rangkuman Feedback AI & Pusat Tindak Lanjut')}>
      <div className="action-center-intro">
        <div>
          <p className="eyebrow">{text(language, 'STUDENT 2 · FEEDBACK INTELLIGENCE', 'STUDENT 2 · INTELIJEN FEEDBACK')}</p>
          <p className="muted">{text(language, 'Whole-archive insights. The figures and charts below use all imported batches, not only the currently visible findings page.', 'Wawasan seluruh arsip. Angka dan grafik di bawah menggunakan seluruh batch yang diimpor, bukan hanya halaman temuan yang sedang dibuka.')}</p>
        </div>
        <div className="action-center-button-group">
          <button className="primary" onClick={onGenerateSummary} disabled={loading || stats.totalFeedback === 0 || stats.totalFindings === 0}>
            {loading
              ? text(language, 'Generating…', 'Membuat rangkuman…')
              : summary
                ? text(language, 'Regenerate AI summary', 'Buat ulang rangkuman AI')
                : text(language, 'Generate AI summary', 'Buat rangkuman AI')}
          </button>
          {stats.totalFeedback > 0 && stats.totalFindings === 0 && <small className="muted action-center-ai-hint">{text(language, 'AI synthesis becomes available after feedback analysis produces supported findings.', 'Rangkuman AI tersedia setelah analisis menghasilkan temuan yang didukung bukti.')}</small>}
        </div>
      </div>

      <div className="stat-grid action-center-stat-grid">
        <Stat label={text(language, 'Total feedback', 'Total feedback')} value={stats.totalFeedback} />
        <Stat label={text(language, 'Analyzed feedback', 'Feedback dianalisis')} value={stats.analyzedFeedback} />
        <Stat label={text(language, 'Need attention', 'Perlu perhatian')} value={stats.actionCandidates} />
        <Stat label={text(language, 'Minority findings', 'Temuan minoritas')} value={stats.minorityFindings} />
      </div>

      <div className="action-analysis-progress">
        <div className="progress-caption">
          <b>{text(language, 'Analysis coverage across all batches', 'Cakupan analisis seluruh batch')}</b>
          <span>{analysisPercent}%</span>
        </div>
        <div className="progress-track"><div className="progress-fill" style={{ width: analysisPercent + '%' }} /></div>
        <small>
          {awaitingAnalysis.toLocaleString()} {text(language, 'awaiting analysis', 'menunggu analisis')} ·
          {' '}{stats.skippedFeedback.toLocaleString()} {text(language, 'skipped', 'dilewati')} ·
          {' '}{stats.failedFeedback.toLocaleString()} {text(language, 'failed', 'gagal')}
          {stats.activeBatches > 0 ? ' · ' + stats.activeBatches + ' ' + text(language, 'batches processing', 'batch diproses') : ''}
        </small>
      </div>

      <div className="action-center-summary-card analytics-card">
        <header>
          <div>
            <p className="eyebrow">{summary ? text(language, 'AI-GENERATED SYNTHESIS', 'SINTESIS YANG DIBUAT AI') : text(language, 'ARCHIVE SUMMARY', 'RANGKUMAN ARSIP')}</p>
            <h2>{text(language, 'What are students telling us?', 'Apa yang disampaikan mahasiswa?')}</h2>
          </div>
          {summary && <span className="status approved">{summary.modelId}</span>}
        </header>
        <p>{summary?.overallSummary ?? data.summary}</p>
        {summary?.keyThemes?.length ? <div className="action-center-theme-list">
          {summary.keyThemes.map((theme, index) => <article key={theme.label + index}>
            <b>{theme.label}</b><p>{theme.observation}</p>
            {theme.findingCodes.length > 0 && <small>{text(language, 'Evidence-linked findings', 'Temuan terkait bukti')}: {theme.findingCodes.join(', ')}</small>}
          </article>)}
        </div> : data.topThemes.length > 0 ? <div className="action-center-theme-chips">
          {data.topThemes.map((theme) => <span key={theme.aspectCode}>
            {theme.aspectCode.replaceAll('_', ' ')} <b>{theme.count}</b>
          </span>)}
        </div> : <p className="empty-chart">{text(language, 'No classified themes yet. Check whether the imported feedback has finished analysis.', 'Belum ada tema yang berhasil diklasifikasikan. Periksa apakah analisis feedback sudah selesai.')}</p>}
        {summary?.caveats?.length ? <ul className="action-caveats">{summary.caveats.map((item, index) => <li key={index}>{item}</li>)}</ul> : null}
        <small className="chart-footnote">{text(language, 'AI-generated recommendations are advisory. Verify source evidence and the responsible service context before taking action.', 'Rekomendasi AI bersifat saran. Periksa bukti sumber dan konteks layanan sebelum mengambil tindakan.')}</small>
      </div>
    </Panel>

    {summary?.recommendedActions?.length ? <Panel title={text(language, 'AI suggested next steps', 'Saran tindak lanjut dari AI')}>
      <div className="action-ai-recommendations">
        {summary.recommendedActions.map((action, index) => <article key={action.findingCode + index}>
          <div className="action-item-heading"><b>{action.findingCode}</b><span className={'action-tag ' + action.priority}>{action.priority.toUpperCase()}</span></div>
          <p>{action.rationale}</p>
          <ol>{action.steps.map((step, stepIndex) => <li key={stepIndex}>{step}</li>)}</ol>
          <small>{text(language, 'Action type', 'Jenis tindak lanjut')}: {action.actionType.replaceAll('_', ' ')}</small>
        </article>)}
      </div>
    </Panel> : null}

    <Panel title={text(language, 'Feedback that may need follow-up', 'Feedback yang mungkin memerlukan tindak lanjut')}>
      <p className="muted">{text(language, 'Review the reason, source evidence, and suggested next steps for each finding.', 'Periksa alasan, bukti sumber, dan saran langkah berikutnya untuk setiap temuan.')}</p>
      {data.items.length ? <div className="action-item-list">
        {data.items.map((item) => <article className="analytics-card action-item-card" key={item.findingCode}>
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
      </div> : <p className="empty-chart">{text(language, 'No findings need attention yet. If analysis is still running, this list will populate when it finishes.', 'Belum ada temuan yang perlu ditindaklanjuti. Jika analisis masih berjalan, daftar ini akan terisi setelah selesai.')}</p>}
    </Panel>
  </>;
}
