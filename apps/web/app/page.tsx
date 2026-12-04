'use client';

import { type FormEvent, useEffect, useState } from 'react';
import { api, getToken, setToken } from '@/lib/api';
import { formatTranslation, translate, translateToken, type Language, type TranslationKey } from '@/lib/i18n';
import { BatchTable, FindingTable, Pagination, Panel, Stat } from '@/components/task-a-workspace';

type User = { id: number; name: string; email: string; role: string };
type PageResponse<T> = { items: T[]; page: number; pageSize: number; total: number; totalPages: number };
type WorkspaceStats = { batches: number; feedbackRecords: number; findings: number; pendingReview: number; activeBatches: number };
type Batch = { id: number; batchCode: string; title: string | null; status: string; stats?: { totalFeedbacks?: number; processedFeedbacks?: number; analyzedFeedbacks?: number; skippedFeedbacks?: number; failedFeedbacks?: number; progressPercent?: number } | null; errorMessage?: string | null; _count: { records: number; findings: number } };
type Evidence = { quote: string; startChar: number | null; endChar: number | null; status: string };
type Mention = {
  aspectCode: string; proposedAspectLabel: string | null; sentiment: string;
  reasonCategory: string; reasonType: string; reasonDescription: string | null; evidence: Evidence[];
};
type FeedbackRecord = {
  id: number; feedbackId: string; feedbackIdGenerated: boolean; questionId: string | null; commentText: string;
  submittedAt: string | null; qualityFlags: string[] | null;
  analysis: { status: string; qualityFlags: string[] | null; modelId: string | null; errorMessage: string | null; aspectMentions: Mention[] } | null;
};
type BatchDetails = Batch & { records: FeedbackRecord[]; findings: Finding[] };
type Finding = {
  id: number; findingCode: string; issueTitle: string; issueSummary: string; aspectCode: string;
  findingType: string; reviewStatus: string; uniqueFeedbackCount: number; mentionCount: number;
  sentimentDistribution: Record<string, number>; minorityViews: Array<{ feedback_id?: string; sentiment?: string; summary?: string }>;
};
type FindingDetails = Finding & {
  feedbackLinks: Array<{ feedbackRecord: FeedbackRecord }>;
  reviews: Array<{ action: string; note: string | null; createdAt: string; reviewer: { name: string } | null }>;
};

function LanguageSwitcher({ language, onChange }: { language: Language; onChange: (language: Language) => void }) {
  return <label className="language-switcher">
    <span>{translate('language', language)}</span>
    <select value={language} onChange={(event) => onChange(event.target.value as Language)} aria-label={translate('language', language)}>
      <option value="en">English</option>
      <option value="id">Bahasa Indonesia</option>
    </select>
  </label>;
}

function BrandGlyph() {
  return <svg viewBox="0 0 48 48" role="img" aria-label="FeedbackTrace logo">
    <circle cx="20" cy="19" r="13" fill="none" stroke="currentColor" strokeWidth="4" />
    <path d="M29.5 28.5 41 40" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
    <path d="M13 16h14M13 21h10" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M13 26h7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
  </svg>;
}

export default function HomePage() {
  const [token, setTokenState] = useState<string | null>(null);
  const [language, setLanguage] = useState<Language>('en');
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [page, setPage] = useState<'overview' | 'batches' | 'batch-detail' | 'findings' | 'service-priorities' | 'documents' | 'recommendations'>('overview');
  const [batches, setBatches] = useState<Batch[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [overviewStats, setOverviewStats] = useState<WorkspaceStats>({ batches: 0, feedbackRecords: 0, findings: 0, pendingReview: 0, activeBatches: 0 });
  const [batchSearch, setBatchSearch] = useState('');
  const [batchStatus, setBatchStatus] = useState('');
  const [batchPage, setBatchPage] = useState(1);
  const [batchTotalPages, setBatchTotalPages] = useState(1);
  const [batchTotal, setBatchTotal] = useState(0);
  const [findingSearch, setFindingSearch] = useState('');
  const [findingStatus, setFindingStatus] = useState('');
  const [findingAspect, setFindingAspect] = useState('');
  const [findingPage, setFindingPage] = useState(1);
  const [findingTotalPages, setFindingTotalPages] = useState(1);
  const [findingTotal, setFindingTotal] = useState(0);
  const [selectedBatch, setSelectedBatch] = useState<BatchDetails | null>(null);
  const [selectedFinding, setSelectedFinding] = useState<FindingDetails | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editNote, setEditNote] = useState('');
  const [csv, setCsv] = useState<File | null>(null);
  const [batchTitle, setBatchTitle] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const t = (key: TranslationKey) => translate(key, language);
  const tb = (english: string, indonesian: string) => language === 'id' ? indonesian : english;

  function changeLanguage(nextLanguage: Language) {
    setLanguage(nextLanguage);
    window.localStorage.setItem('feedbacktrace-language', nextLanguage);
  }

  async function loadWorkspace(options: { batchPage?: number; findingPage?: number } = {}) {
    const nextBatchPage = options.batchPage ?? batchPage;
    const nextFindingPage = options.findingPage ?? findingPage;
    const batchParams = new URLSearchParams({ page: String(nextBatchPage), pageSize: '10' });
    if (batchSearch.trim()) batchParams.set('search', batchSearch.trim());
    if (batchStatus) batchParams.set('status', batchStatus);
    const findingParams = new URLSearchParams({ page: String(nextFindingPage), pageSize: '10' });
    if (findingSearch.trim()) findingParams.set('search', findingSearch.trim());
    if (findingStatus) findingParams.set('reviewStatus', findingStatus);
    if (findingAspect.trim()) findingParams.set('aspectCode', findingAspect.trim());
    const [batchResult, findingResult, summary] = await Promise.all([
      api<PageResponse<Batch>>('/api/v1/task-a/batches?' + batchParams.toString()),
      api<PageResponse<Finding>>('/api/v1/task-a/findings?' + findingParams.toString()),
      api<WorkspaceStats>('/api/v1/task-a/overview'),
    ]);
    setBatches(batchResult.items);
    setBatchPage(batchResult.page);
    setBatchTotalPages(batchResult.totalPages);
    setBatchTotal(batchResult.total);
    setFindings(findingResult.items);
    setFindingPage(findingResult.page);
    setFindingTotalPages(findingResult.totalPages);
    setFindingTotal(findingResult.total);
    setOverviewStats(summary);
  }

  useEffect(() => {
    const storedLanguage = window.localStorage.getItem('feedbacktrace-language');
    if (storedLanguage === 'en' || storedLanguage === 'id') setLanguage(storedLanguage);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    const existing = getToken();
    if (!existing) return;
    setTokenState(existing);
    api<User>('/api/v1/auth/me').then(setUser).catch(() => {
      setToken(null);
      setTokenState(null);
    });
  }, []);

  useEffect(() => {
    if (!token || !user) return;
    loadWorkspace().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : t('unableToLoadWorkspace')));
  }, [token, user]);

  const hasActiveBatches = overviewStats.activeBatches > 0 || Boolean(selectedBatch && ['queueing', 'pending', 'processing'].includes(selectedBatch.status));

  useEffect(() => {
    if (!token || !user || !hasActiveBatches) return;
    const refresh = async () => {
      try {
        await loadWorkspace();
        if (selectedBatch && ['queueing', 'pending', 'processing'].includes(selectedBatch.status)) {
          const detail = await api<BatchDetails>('/api/v1/task-a/batches/' + selectedBatch.id + '/results');
          setSelectedBatch(detail);
        }
      } catch {
        // Keep the last successfully loaded workspace visible during transient polling errors.
      }
    };
    const timer = window.setInterval(() => { void refresh(); }, 3000);
    return () => window.clearInterval(timer);
  }, [token, user, hasActiveBatches, selectedBatch?.id, selectedBatch?.status]);

  const stats = overviewStats;

  async function login(event: FormEvent) {
    event.preventDefault();
    setLoading(true); setError('');
    try {
      const result = await api<{ accessToken: string; user: User }>('/api/v1/auth/login', {
        method: 'POST', body: JSON.stringify({ email, password }),
      });
      setToken(result.accessToken);
      setTokenState(result.accessToken);
      setUser(result.user);
      setPassword('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('signInFailed'));
    } finally { setLoading(false); }
  }

  function logout() {
    setToken(null); setTokenState(null); setUser(null);
    setBatches([]); setFindings([]); setOverviewStats({ batches: 0, feedbackRecords: 0, findings: 0, pendingReview: 0, activeBatches: 0 }); setSelectedBatch(null); setSelectedFinding(null);
  }

  async function openBatch(batch: Batch) {
    setLoading(true); setError(''); setMessage('');
    try {
      const detail = await api<BatchDetails>('/api/v1/task-a/batches/' + batch.id + '/results');
      setSelectedBatch(detail);
      setPage('batch-detail');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('unableToLoadBatch'));
    } finally { setLoading(false); }
  }

  async function openFinding(finding: Finding) {
    setSelectedFinding(null); setLoading(true); setError(''); setMessage('');
    try {
      const detail = await api<FindingDetails>('/api/v1/task-a/findings/' + encodeURIComponent(finding.findingCode));
      setSelectedFinding(detail);
      setEditTitle(detail.issueTitle);
      setEditSummary(detail.issueSummary);
      setEditNote('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('unableToLoadFinding'));
    } finally { setLoading(false); }
  }

  async function importBatch(event: FormEvent) {
    event.preventDefault();
    if (!csv) { setError(t('selectCsvFirst')); return; }
    if (csv.size > 10 * 1024 * 1024) { setError(t('csvSizeLimit')); return; }
    setLoading(true); setError(''); setMessage('');
    try {
      const form = new FormData();
      form.set('file', csv);
      if (batchTitle) form.set('title', batchTitle);
      form.set('source', 'csv_import');
      const result = await api<{ batchCode: string; feedbackCount: number; status: string; queueError?: string }>('/api/v1/task-a/batches', { method: 'POST', body: form });
      setMessage(result.status === 'failed'
        ? formatTranslation(t('importedQueueError'), { count: result.feedbackCount, code: result.batchCode, error: result.queueError ?? '' })
        : formatTranslation(t('importedQueued'), { count: result.feedbackCount, code: result.batchCode }));
      setCsv(null); setBatchTitle('');
      await loadWorkspace({ batchPage: 1 });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('csvImportFailed'));
    } finally { setLoading(false); }
  }

  async function review(action: 'approve' | 'reject' | 'edit') {
    if (!selectedFinding) return;
    setLoading(true); setError(''); setMessage('');
    try {
      const body = action === 'edit'
        ? { action, issueTitle: editTitle, issueSummary: editSummary, note: editNote }
        : { action, note: editNote || 'Reviewed in FeedbackTrace Node.js workspace.' };
      await api('/api/v1/task-a/findings/' + encodeURIComponent(selectedFinding.findingCode) + '/review', {
        method: 'POST', body: JSON.stringify(body),
      });
      setMessage(formatTranslation(t('findingUpdated'), {
        code: selectedFinding.findingCode,
        action: translateToken(action, language),
      }));
      setSelectedFinding(null);
      await loadWorkspace({ findingPage: 1 });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('reviewFailed'));
    } finally { setLoading(false); }
  }

  async function retryBatch(batchId: number) {
    setLoading(true); setError(''); setMessage('');
    try {
      const result = await api<{ jobId: string; alreadyQueued?: boolean }>('/api/v1/task-a/batches/' + batchId + '/analyze', { method: 'POST' });
      setMessage(result.alreadyQueued ? t('analysisAlreadyQueued') : t('analysisRequeued'));
      await loadWorkspace();
      const detail = await api<BatchDetails>('/api/v1/task-a/batches/' + batchId + '/results');
      setSelectedBatch(detail);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('retryQueueFailed'));
    } finally { setLoading(false); }
  }

  async function deleteBatch(batch: Batch) {
    const confirmed = window.confirm(
      formatTranslation(t('deleteConfirm'), { code: batch.batchCode }),
    );
    if (!confirmed) return;

    setLoading(true); setError(''); setMessage('');
    try {
      const result = await api<{ deletedRecords: number; deletedFindings: number }>(
        '/api/v1/task-a/batches/' + batch.id,
        { method: 'DELETE' },
      );
      if (selectedBatch?.id === batch.id) {
        setSelectedBatch(null);
        setPage('batches');
      }
      setMessage(formatTranslation(t('deletedBatch'), {
        code: batch.batchCode,
        records: result.deletedRecords,
        findings: result.deletedFindings,
      }));
      await loadWorkspace({ batchPage: 1 });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('deleteFailed'));
    } finally { setLoading(false); }
  }


  if (!token || !user) {
    return <main className="login-shell">
      <section className="login-intro">
        <div className="login-brand"><span className="brand-mark"><BrandGlyph /></span><span>Feedback<strong>Trace</strong></span></div>
        <LanguageSwitcher language={language} onChange={changeLanguage} />
        <p className="eyebrow">{t('fromStudentVoices')}</p>
        <h1>{t('loginSlogan')}</h1>
        <p>{t('loginDescription')}</p>
        <div className="login-steps">
          <span><b>01</b> {t('analyzeFeedback')}</span>
          <span><b>02</b> {t('reviewEvidence')}</span>
          <span><b>03</b> {t('prioritizeAction')}</span>
        </div>
      </section>
      <form className="login-card" onSubmit={login}>
        <div className="login-card-heading"><span className="brand-mark"><BrandGlyph /></span><div><p className="eyebrow">{t('staffWorkspace')}</p><h2>{t('welcomeBack')}</h2></div></div>
        <p className="muted">{t('signInDescription')}</p>
        {error && <div className="alert error">{error}</div>}
        <label>{t('email')}<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>{t('password')}<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <button className="primary full" disabled={loading}>{loading ? t('signingIn') : t('signIn')}</button>
        <small className="muted">{t('setupStaffHint')}</small>
      </form>
    </main>;
  }

  const pageTitle = page === 'overview' ? t('dashboard')
    : page === 'batches' ? t('feedbackBatches')
    : page === 'findings' ? t('feedbackAnalysis')
    : page === 'service-priorities' ? tb('Service Priorities', 'Prioritas Layanan')
    : page === 'documents' ? tb('University Documents', 'Dokumen Universitas')
    : page === 'recommendations' ? tb('Recommendations', 'Rekomendasi')
    : t('batchDetails');

  const sentimentTotals = findings.reduce((totals, finding) => {
    Object.entries(finding.sentimentDistribution ?? {}).forEach(([label, count]) => {
      const key = label.toLowerCase();
      if (key.includes('positive') || key.includes('positif')) totals.positive += count;
      else if (key.includes('neutral') || key.includes('netral')) totals.neutral += count;
      else if (key.includes('negative') || key.includes('negatif')) totals.negative += count;
    });
    return totals;
  }, { positive: 0, neutral: 0, negative: 0 });
  const sentimentTotal = sentimentTotals.positive + sentimentTotals.neutral + sentimentTotals.negative;
  const positiveEnd = sentimentTotal ? sentimentTotals.positive / sentimentTotal * 100 : 0;
  const neutralEnd = sentimentTotal ? positiveEnd + sentimentTotals.neutral / sentimentTotal * 100 : 0;
  const sentimentBackground = sentimentTotal
    ? `conic-gradient(#1689eb 0% ${positiveEnd}%, #aebdce ${positiveEnd}% ${neutralEnd}%, #f59b21 ${neutralEnd}% 100%)`
    : 'conic-gradient(#d9e5f2 0% 100%)';
  const aspectCounts = Array.from(findings.reduce((counts, finding) => {
    const label = translateToken(finding.aspectCode, language);
    counts.set(label, (counts.get(label) ?? 0) + 1);
    return counts;
  }, new Map<string, number>()).entries()).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const maxAspectCount = Math.max(1, ...aspectCounts.map(([, count]) => count));

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setPage('overview'); }}>
        <span className="brand-mark"><BrandGlyph /></span>
        <span><b>Feedback<span>Trace</span></b><small>{t('brandTagline')}</small></span>
      </a>
      <p className="nav-label">{t('mainMenu')}</p>
      {(['overview', 'batches', 'findings'] as const).map((item) =>
        <button key={item} className={'nav-item ' + (page === item || (item === 'batches' && page === 'batch-detail') ? 'active' : '')}
          onClick={() => { setPage(item); setSelectedFinding(null); setSelectedBatch(null); }}>
          {({ overview: t('dashboard'), batches: t('feedbackBatches'), findings: t('feedbackAnalysis') } as const)[item]}
        </button>)}
      <p className="nav-label taskb-nav-label">{tb('Task B · Decision Intelligence', 'Task B · Intelijen Kualitas Layanan')}</p>
      {(['service-priorities', 'documents', 'recommendations'] as const).map((item) =>
        <button key={item} className={'nav-item ' + (page === item ? 'active' : '')}
          onClick={() => { setPage(item); setSelectedFinding(null); setSelectedBatch(null); }}>
          {item === 'service-priorities' ? tb('Service Priorities', 'Prioritas Layanan')
            : item === 'documents' ? tb('University Documents', 'Dokumen Universitas')
            : tb('Recommendations', 'Rekomendasi')}
        </button>)}
      <div className="sidebar-note"><span className="sidebar-note-dot" /><div><b>FeedbackTrace AI</b><small>{t('evidenceLedImprovement')}</small></div></div>
      <div className="sidebar-bottom"><div><b>{user.name}</b><small>{translateToken(user.role, language)}</small></div><button className="quiet" onClick={logout}>{t('signOut')}</button></div>
    </aside>
    <main className="main">
      <header className="topbar">
        <div className="breadcrumbs"><span>FeedbackTrace</span><b>/</b><strong>{pageTitle}</strong></div>
        <div className="topbar-controls"><LanguageSwitcher language={language} onChange={changeLanguage} /><div className="topbar-user"><span className="user-avatar">{user.name.slice(0, 1).toUpperCase()}</span><span className="user-label">{user.email}</span></div></div>
      </header>
      <section className="content">
        {message && <div className="alert success">{message}</div>}
        {error && <div className="alert error">{error}</div>}
        {page === 'overview' && <>
          <section className="welcome-banner">
            <div className="welcome-copy">
              <p className="eyebrow">{t('studentFeedbackIntelligence')}</p>
              <h1>{t('overviewHeadline')}</h1>
              <p>{t('overviewDescription')}</p>
              <button className="primary" onClick={() => setPage('batches')}>{t('importStudentFeedback')} <span aria-hidden="true">→</span></button>
            </div>
            <div className="welcome-visual" aria-hidden="true"><div className="welcome-orbit orbit-one" /><div className="welcome-orbit orbit-two" /><div className="welcome-bubble"><span /><span /><span /></div><div className="welcome-spark">✦</div></div>
          </section>

          <div className="overview-section-heading"><div><p className="eyebrow">{t('workspaceSnapshot')}</p><h2>{t('feedbackAtGlance')}</h2></div><span className="live-indicator">{t('liveWorkspaceData')}</span></div>
          <div className="stat-grid overview-stats">
            <Stat label={t('totalBatches')} value={stats.batches} />
            <Stat label={t('totalFeedback')} value={stats.feedbackRecords} />
            <Stat label={t('consolidatedFindings')} value={stats.findings} />
            <Stat label={t('awaitingStaffReview')} value={stats.pendingReview} />
          </div>

          <div className="analytics-grid">
            <section className="analytics-card">
              <header><div><p className="eyebrow">{t('sentimentOverview')}</p><h2>{t('studentSentiment')}</h2></div><span className="chart-context">{t('loadedFindings')}</span></header>
              <div className="sentiment-layout">
                <div className="donut-chart" style={{ background: sentimentBackground }}><div className="donut-hole"><strong>{sentimentTotal.toLocaleString()}</strong><span>{t('mentions')}</span></div></div>
                <div className="sentiment-legend">
                  <div><i className="legend-dot positive" /><span>{t('positive')}</span><b>{sentimentTotals.positive.toLocaleString()}</b></div>
                  <div><i className="legend-dot neutral" /><span>{t('neutral')}</span><b>{sentimentTotals.neutral.toLocaleString()}</b></div>
                  <div><i className="legend-dot negative" /><span>{t('negative')}</span><b>{sentimentTotals.negative.toLocaleString()}</b></div>
                </div>
              </div>
              <p className="chart-footnote">{t('sentimentFootnote')}</p>
            </section>
            <section className="analytics-card">
              <header><div><p className="eyebrow">{t('serviceThemes')}</p><h2>{t('mostRepresentedAspects')}</h2></div><span className="chart-context">{t('currentPage')}</span></header>
              {aspectCounts.length ? <div className="aspect-chart">{aspectCounts.map(([label, count]) =>
                <div className="aspect-bar-row" key={label}>
                  <span title={label}>{label}</span><div className="aspect-track"><div className="aspect-bar" style={{ width: (count / maxAspectCount * 100) + '%' }} /></div><b>{count}</b>
                </div>)}</div> : <p className="empty-chart">{t('noServiceAspects')}</p>}
              <p className="chart-footnote">{t('findingsPageCountNote')}</p>
            </section>
          </div>

          <div className="overview-section-heading workflow-heading"><div><p className="eyebrow">{t('fromFeedbackToAction')}</p><h2>{t('howItWorks')}</h2></div></div>
          <div className="workflow-grid">
            <button className="workflow-card" onClick={() => setPage('batches')}>
              <span className="workflow-number">01</span><span className="workflow-icon speech-icon">•••</span>
              <b>{t('analyzeFeedback')}</b><p>{language === 'id' ? 'AI mengidentifikasi aspek layanan, sentimen, dan alasan di balik masukan mahasiswa.' : 'AI identifies service aspects, sentiment, and the reasons behind student feedback.'}</p>
              <span className="workflow-task task-a">{t('taskAStudentIntelligence')}</span>
            </button>
            <button className="workflow-card" onClick={() => setPage('service-priorities')}>
              <span className="workflow-number">02</span><span className="workflow-icon chart-icon">↗</span>
              <b>{t('prioritizeServiceIssues')}</b><p>{t('prioritizeDescription')}</p>
              <span className="workflow-task task-b">{t('taskBServicePrioritization')}</span>
            </button>
            <button className="workflow-card" onClick={() => setPage('recommendations')}>
              <span className="workflow-number">03</span><span className="workflow-icon idea-icon">✦</span>
              <b>{t('developRecommendations')}</b><p>{t('recommendationsDescription')}</p>
              <span className="workflow-task task-b">{t('taskBDecisionIntelligence')}</span>
            </button>
          </div>

          <section className="value-strip">
            <h2>{t('whyFeedbackTrace')}</h2>
            <div><b>{t('understandStudentVoices')}</b><span>{t('structuredFeedbackInsight')}</span></div>
            <div><b>{t('preserveOriginalEvidence')}</b><span>{t('traceableSourceComments')}</span></div>
            <div><b>{t('setServicePriorities')}</b><span>{t('focusImportantIssues')}</span></div>
            <div><b>{t('supportBetterDecisions')}</b><span>{t('clearImprovementDirection')}</span></div>
          </section>

          <Panel title={t('latestFeedbackBatches')}><BatchTable batches={batches.slice(0, 6)} onSelect={openBatch} onDelete={deleteBatch} language={language} /></Panel>
          <Panel title={t('recentFindings')}><FindingTable findings={findings.slice(0, 6)} onSelect={openFinding} language={language} /></Panel>
        </>}
        {page === 'batches' && <>
          <div className="page-heading"><div><p className="eyebrow">{t('taskAInputProcessing')}</p><h1>{t('feedbackBatches')}</h1><p className="muted">{t('uploadQueueDescription')}</p></div></div>
          <Panel title={t('importFeedbackCsv')}>
            <form className="import-form" onSubmit={importBatch}>
              <label>{t('batchTitle')}<input value={batchTitle} onChange={(e) => setBatchTitle(e.target.value)} placeholder={t('batchTitlePlaceholder')} /></label>
              <label>{t('csvFile')}<input type="file" accept=".csv,text/csv" onChange={(e) => setCsv(e.target.files?.[0] ?? null)} required /></label>
              <p className="muted">{t('csvRequiredNote')}</p>
              <button className="primary" disabled={loading || !csv}>{loading ? t('importing') : t('importAndQueue')}</button>
            </form>
          </Panel>
          <Panel title={t('allBatches')}>
            <div className="filter-row">
              <label>{t('search')}<input value={batchSearch} onChange={(e) => setBatchSearch(e.target.value)} placeholder={t('batchSearchPlaceholder')} /></label>
              <label>{t('status')}<select value={batchStatus} onChange={(e) => setBatchStatus(e.target.value)}><option value="">{t('allStatuses')}</option><option value="queueing">{t('queueing')}</option><option value="pending">{t('pending')}</option><option value="processing">{t('processing')}</option><option value="completed">{t('completed')}</option><option value="partially_completed">{t('partial')}</option><option value="failed">{t('failed')}</option></select></label>
              <button className="primary" disabled={loading} onClick={() => void loadWorkspace({ batchPage: 1 })}>{t('applyFilters')}</button>
            </div>
            <BatchTable batches={batches} onSelect={openBatch} onDelete={deleteBatch} language={language} />
            <Pagination page={batchPage} totalPages={batchTotalPages} total={batchTotal} onChange={(next) => void loadWorkspace({ batchPage: next })} language={language} />
          </Panel>
        </>}
        {page === 'batch-detail' && selectedBatch && <>
          <div className="page-heading">
            <div><p className="eyebrow">TASK A · {selectedBatch.batchCode}</p><h1>{selectedBatch.title || selectedBatch.batchCode}</h1><p className="muted">{t('batchStatus')}: {translateToken(selectedBatch.status, language)}</p></div>
            <div className="actions">
              {['failed', 'partially_completed'].includes(selectedBatch.status) && <button className="primary" disabled={loading} onClick={() => retryBatch(selectedBatch.id)}>{t('retryAnalysis')}</button>}
              {!['queueing', 'pending', 'processing'].includes(selectedBatch.status) && <button className="danger" disabled={loading} onClick={() => void deleteBatch(selectedBatch)}>{t('deleteBatch')}</button>}
              <button onClick={() => { setSelectedBatch(null); setPage('batches'); }}>{t('backToBatches')}</button>
            </div>
          </div>
          {selectedBatch.stats && <div className="progress-panel">
            <div className="progress-caption"><b>{t('analysisProgress')}</b><span>{selectedBatch.stats.progressPercent ?? 0}%</span></div>
            <div className="progress-track"><div className="progress-fill" style={{ width: (selectedBatch.stats.progressPercent ?? 0) + '%' }} /></div>
            <small>{selectedBatch.stats.processedFeedbacks ?? 0} / {selectedBatch.stats.totalFeedbacks ?? selectedBatch.records.length} {t('recordsProcessed')}</small>
            {selectedBatch.errorMessage && <p className="muted">{selectedBatch.errorMessage}</p>}
          </div>}
          <div className="stat-grid">
            <Stat label={t('feedbackRecords')} value={selectedBatch.records.length} />
            <Stat label={t('consolidatedFindings')} value={selectedBatch.findings.length} />
            <Stat label={t('analyzed')} value={selectedBatch.records.filter((record) => record.analysis?.status === 'analyzed').length} />
            <Stat label={t('failedOrSkipped')} value={selectedBatch.records.filter((record) => ['failed', 'skipped'].includes(record.analysis?.status ?? '')).length} />
          </div>
          <Panel title={t('originalFeedbackAndEvidence')}>
            {selectedBatch.records.map((record) => <article className="feedback-detail" key={record.id}>
              <div className="evidence-heading"><b>{record.feedbackId}{record.feedbackIdGenerated ? ' · ' + t('generated') : ''}</b><span>{record.questionId ?? t('questionNotSupplied')}</span><span className={'status ' + (record.analysis?.status ?? 'pending')}>{translateToken(record.analysis?.status ?? 'pending', language)}</span></div>
              <p className="source-comment">{record.commentText || t('emptyComment')}</p>
              {record.analysis?.errorMessage && <p className="muted">{record.analysis.errorMessage}</p>}
              {record.analysis?.aspectMentions.map((mention, index) => <div className="mention-detail" key={record.id + '-' + index}>
                <div className="evidence-heading"><b>{translateToken(mention.proposedAspectLabel || mention.aspectCode, language)}</b><span>{translateToken(mention.sentiment, language)}</span><span>{translateToken(mention.reasonCategory, language)}</span></div>
                <p className="muted">{mention.reasonDescription || t('noReasonDescription')}</p>
                {mention.evidence.map((item, evidenceIndex) => <blockquote className="evidence-quote" key={evidenceIndex}>
                  “{item.quote}” <small>{translateToken(item.status, language)} · {item.startChar ?? '—'}–{item.endChar ?? '—'}</small>
                </blockquote>)}
              </div>)}
            </article>)}
          </Panel>
        </>}
        {page === 'findings' && <>
          <div className="page-heading"><div><p className="eyebrow">{t('taskAHumanValidation')}</p><h1>{t('findingReview')}</h1><p className="muted">{t('approvedEligible')}</p></div></div>
          {selectedFinding && <Panel title={selectedFinding.findingCode}>
            <h3>{selectedFinding.issueTitle}</h3><p>{selectedFinding.issueSummary}</p>
            <p className="muted">{t('aspect')}: {translateToken(selectedFinding.aspectCode, language)} · {t('support')}: {selectedFinding.uniqueFeedbackCount} {t('feedback')} / {selectedFinding.mentionCount} {t('mentions')}</p>
            <div className="evidence-heading">{Object.entries(selectedFinding.sentimentDistribution ?? {}).map(([label, count]) => <span key={label}>{translateToken(label, language)}: {count}</span>)}</div>
            {selectedFinding.minorityViews?.length > 0 && <div className="detail-list"><b>{t('minorityViews')}</b>{selectedFinding.minorityViews.map((view, index) => <p key={index} className="muted">{view.feedback_id || t('feedbackFallback')} · {translateToken(view.sentiment || 'different_view', language)} · {view.summary || t('alternativeViewRetained')}</p>)}</div>}
            <div className="detail-list"><b>{t('supportingOriginalFeedback')}</b>
              {selectedFinding.feedbackLinks.map((link) => <article className="feedback-detail" key={link.feedbackRecord.id}>
                <div className="evidence-heading"><b>{link.feedbackRecord.feedbackId}{link.feedbackRecord.feedbackIdGenerated ? ' · generated' : ''}</b><span>{link.feedbackRecord.questionId ?? 'Question not supplied'}</span></div>
                <p className="source-comment">{link.feedbackRecord.commentText}</p>
                {link.feedbackRecord.analysis?.aspectMentions.flatMap((mention) => mention.evidence).map((item, index) =>
                  <blockquote className="evidence-quote" key={index}>“{item.quote}” <small>{translateToken(item.status, language)}</small></blockquote>)}
              </article>)}
            </div>
            {selectedFinding.reviewStatus === 'pending_review' ? <>
              <div className="import-form">
                <label>{t('editedIssueTitle')}<input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} maxLength={255} /></label>
                <label>{t('editedIssueSummary')}<textarea value={editSummary} onChange={(e) => setEditSummary(e.target.value)} rows={3} maxLength={2000} /></label>
                <label>{t('staffNote')}<textarea value={editNote} onChange={(e) => setEditNote(e.target.value)} rows={2} maxLength={2000} /></label>
              </div>
              <div className="actions">
                <button className="primary" disabled={loading || !editTitle.trim() || !editSummary.trim()} onClick={() => review('edit')}>{t('saveEdits')}</button>
                <button className="primary" disabled={loading} onClick={() => review('approve')}>{t('approveFinding')}</button>
                <button className="danger" disabled={loading} onClick={() => review('reject')}>{t('rejectFinding')}</button>
                <button onClick={() => setSelectedFinding(null)}>{t('close')}</button>
              </div>
            </> : <p className="muted">{t('alreadyReviewedHistory')} {selectedFinding.reviews.map((item) => translateToken(item.action, language) + ' · ' + (item.reviewer?.name ?? 'unknown reviewer')).join(' · ') || t('noActionsRecorded')}</p>}
          </Panel>}
          <Panel title={t('consolidatedFindings')}>
            <div className="filter-row">
              <label>{t('search')}<input value={findingSearch} onChange={(e) => setFindingSearch(e.target.value)} placeholder={t('findingSearchPlaceholder')} /></label>
              <label>{t('reviewStatus')}<select value={findingStatus} onChange={(e) => setFindingStatus(e.target.value)}><option value="">{t('allStatuses')}</option><option value="pending_review">{t('pendingReview')}</option><option value="approved">{t('approved')}</option><option value="rejected">{t('rejected')}</option></select></label>
              <label>{t('aspect')}<input value={findingAspect} onChange={(e) => setFindingAspect(e.target.value)} placeholder={t('aspectPlaceholder')} /></label>
              <button className="primary" disabled={loading} onClick={() => void loadWorkspace({ findingPage: 1 })}>{t('applyFilters')}</button>
            </div>
            <FindingTable findings={findings} onSelect={openFinding} language={language} />
            <Pagination page={findingPage} totalPages={findingTotalPages} total={findingTotal} onChange={(next) => void loadWorkspace({ findingPage: next })} language={language} />
          </Panel>
        </>}
        {page === 'service-priorities' && <>
          <div className="page-heading taskb-page-heading">
            <div><p className="eyebrow">TASK B · {tb('SERVICE QUALITY DECISION INTELLIGENCE', 'INTELIJEN KEPUTUSAN KUALITAS LAYANAN')}</p><h1>{tb('Service Priorities', 'Prioritas Layanan')}</h1><p className="muted">{tb('An illustrative view of service attributes, importance, performance, and IPA priority quadrants.', 'Tampilan ilustratif atribut layanan, tingkat kepentingan, kinerja, dan kuadran prioritas IPA.')}</p></div>
            <span className="taskb-preview-chip">{tb('Design preview', 'Pratinjau desain')}</span>
          </div>
          <div className="taskb-preview-banner">
            <span className="taskb-preview-mark">i</span>
            <div><b>{tb('Visual design only — Task B is not connected yet.', 'Desain visual saja — Task B belum terhubung.')}</b><p>{tb('All scores and quadrant placements below are illustrative examples from the project brief. No survey data is loaded and no IPA calculation is performed here.', 'Seluruh skor dan penempatan kuadran di bawah merupakan contoh ilustratif dari ringkasan proyek. Belum ada data survei yang dimuat maupun perhitungan IPA yang dijalankan.')}</p></div>
          </div>
          <div className="stat-grid taskb-stat-grid">
            <article className="stat-card"><span>{tb('Sample service attributes', 'Contoh atribut layanan')}</span><strong>3</strong></article>
            <article className="stat-card"><span>{tb('Concentrate Here', 'Perlu diprioritaskan')}</span><strong>2</strong></article>
            <article className="stat-card"><span>{tb('Keep Up the Good Work', 'Pertahankan kinerja')}</span><strong>1</strong></article>
            <article className="stat-card"><span>{tb('Sample rating scale', 'Skala penilaian contoh')}</span><strong>1–5</strong></article>
          </div>
          <div className="taskb-ipa-grid">
            <Panel title={tb('Importance–Performance Analysis matrix', 'Matriks Importance–Performance Analysis')}>
              <div className="taskb-matrix">
                <div className="taskb-quadrant taskb-concentrate"><div><small>QUADRANT I</small><b>{tb('Concentrate Here', 'Prioritas utama')}</b><p>{tb('High importance · Low performance', 'Kepentingan tinggi · Kinerja rendah')}</p></div><div className="taskb-points"><span>Service speed</span><span>Information clarity</span></div></div>
                <div className="taskb-quadrant taskb-keep"><div><small>QUADRANT II</small><b>{tb('Keep Up the Good Work', 'Pertahankan kinerja')}</b><p>{tb('High importance · High performance', 'Kepentingan tinggi · Kinerja tinggi')}</p></div><div className="taskb-points"><span>Staff friendliness</span></div></div>
                <div className="taskb-quadrant taskb-low"><div><small>QUADRANT III</small><b>{tb('Low Priority', 'Prioritas rendah')}</b><p>{tb('Low importance · Low performance', 'Kepentingan rendah · Kinerja rendah')}</p></div><div className="taskb-empty">{tb('No sample attribute', 'Tidak ada atribut contoh')}</div></div>
                <div className="taskb-quadrant taskb-overkill"><div><small>QUADRANT IV</small><b>{tb('Possible Overkill', 'Berlebihan')}</b><p>{tb('Low importance · High performance', 'Kepentingan rendah · Kinerja tinggi')}</p></div><div className="taskb-empty">{tb('No sample attribute', 'Tidak ada atribut contoh')}</div></div>
              </div>
              <p className="taskb-footnote">{tb('Illustrative placements only. The final quadrant reference lines (for example, grand means or scale midpoint) still need to be selected and documented.', 'Penempatan hanya ilustratif. Garis referensi kuadran final (misalnya grand mean atau titik tengah skala) masih perlu ditentukan dan didokumentasikan.')}</p>
            </Panel>
            <Panel title={tb('Attribute scores and gaps', 'Skor atribut dan kesenjangan')}>
              <div className="table-wrap taskb-table-wrap"><table>
                <thead><tr><th>{tb('Service aspect', 'Aspek layanan')}</th><th>{tb('Importance', 'Kepentingan')}</th><th>{tb('Performance', 'Kinerja')}</th><th>{tb('Gap (P − I)', 'Gap (K − Kp)')}</th><th>{tb('Priority', 'Prioritas')}</th></tr></thead>
                <tbody>
                  <tr><td><b>Service speed</b></td><td>4.8</td><td>2.9</td><td className="taskb-gap-negative">−1.9</td><td><span className="status pending">{tb('Concentrate Here', 'Prioritas utama')}</span></td></tr>
                  <tr><td><b>Information clarity</b></td><td>4.7</td><td>3.1</td><td className="taskb-gap-negative">−1.6</td><td><span className="status pending">{tb('Concentrate Here', 'Prioritas utama')}</span></td></tr>
                  <tr><td><b>Staff friendliness</b></td><td>4.5</td><td>4.6</td><td className="taskb-gap-positive">+0.1</td><td><span className="status approved">{tb('Keep Up', 'Pertahankan')}</span></td></tr>
                </tbody>
              </table></div>
              <p className="taskb-footnote">{tb('Gap is shown as performance minus importance. The example values are taken from the project brief, not a live survey.', 'Gap ditampilkan sebagai kinerja dikurangi kepentingan. Nilai contoh diambil dari ringkasan proyek, bukan survei aktif.')}</p>
            </Panel>
          </div>
          <Panel title={tb('Task A approved-findings input gate', 'Gerbang input temuan Task A yang disetujui')}>
            <div className="taskb-gate-grid">
              <div className="taskb-gate-item"><span className="status approved">{tb('Approved example', 'Contoh disetujui')}</span><b>F-001 · Long processing time</b><small>{tb('Service speed · FB-001, FB-002', 'Kecepatan layanan · FB-001, FB-002')}</small></div>
              <div className="taskb-gate-item"><span className="status pending">{tb('Pending example', 'Contoh menunggu')}</span><b>F-002 · Lack of status updates</b><small>{tb('Not eligible for official recommendation generation until approved.', 'Belum dapat digunakan untuk rekomendasi resmi sebelum disetujui.')}</small></div>
            </div>
          </Panel>
        </>}
        {page === 'documents' && <>
          <div className="page-heading taskb-page-heading">
            <div><p className="eyebrow">TASK B · {tb('DOCUMENT KNOWLEDGE BASE', 'BASIS PENGETAHUAN DOKUMEN')}</p><h1>{tb('University Documents', 'Dokumen Universitas')}</h1><p className="muted">{tb('A document library and retrieval-trace layout for institutional policies, SOPs, and service standards.', 'Tata letak pustaka dokumen dan jejak penelusuran untuk kebijakan, SOP, dan standar layanan institusi.')}</p></div>
            <span className="taskb-preview-chip">{tb('Design preview', 'Pratinjau desain')}</span>
          </div>
          <div className="taskb-preview-banner">
            <span className="taskb-preview-mark">i</span>
            <div><b>{tb('Visual design only — document ingestion and retrieval are not connected.', 'Desain visual saja — pemasukan dan penelusuran dokumen belum terhubung.')}</b><p>{tb('The document and passage below are fictional examples from the project brief. They are not verified university regulations.', 'Dokumen dan kutipan di bawah merupakan contoh fiktif dari ringkasan proyek. Keduanya bukan peraturan universitas yang telah diverifikasi.')}</p></div>
          </div>
          <div className="taskb-doc-layout">
            <Panel title={tb('Document library', 'Pustaka dokumen')}>
              <div className="taskb-document-card">
                <div className="taskb-document-icon">PDF</div>
                <div className="taskb-document-copy"><b>SOP-AKD-02</b><span>{tb('Academic administration service procedure · Section 4.2', 'Prosedur layanan administrasi akademik · Bagian 4.2')}</span><small>{tb('Illustrative sample · Not uploaded or indexed', 'Contoh ilustratif · Belum diunggah atau diindeks')}</small></div>
                <span className="status pending">{tb('Example only', 'Contoh saja')}</span>
              </div>
              <div className="taskb-empty-state"><b>{tb('Connect institutional sources', 'Hubungkan dokumen institusi')}</b><p>{tb('Actual university documents can appear here after an authorized upload and indexing workflow is implemented.', 'Dokumen universitas yang sebenarnya dapat ditampilkan di sini setelah alur unggah dan pengindeksan resmi dibuat.')}</p><button className="primary" disabled>{tb('Upload document', 'Unggah dokumen')}</button></div>
            </Panel>
            <Panel title={tb('Retrieval trace preview', 'Pratinjau jejak penelusuran')}>
              <div className="taskb-retrieval-meta"><span><small>{tb('Document', 'Dokumen')}</small><b>SOP-AKD-02</b></span><span><small>{tb('Section', 'Bagian')}</small><b>4.2</b></span><span><small>{tb('Retrieval status', 'Status penelusuran')}</small><b>{tb('Not connected', 'Belum terhubung')}</b></span></div>
              <blockquote className="taskb-document-quote">“Active student letters should be processed within a maximum of two working days after all required documents have been submitted.”</blockquote>
              <p className="taskb-footnote">{tb('Fictional passage shown solely to demonstrate source presentation. Replace it with an actual authorized university document before the live demonstration.', 'Kutipan fiktif ini hanya untuk menunjukkan tampilan sumber. Ganti dengan dokumen universitas resmi yang diizinkan sebelum demonstrasi langsung.')}</p>
              <button className="secondary" disabled>{tb('Retrieve relevant passages', 'Telusuri kutipan relevan')}</button>
            </Panel>
          </div>
        </>}
        {page === 'recommendations' && <>
          <div className="page-heading taskb-page-heading">
            <div><p className="eyebrow">TASK B · {tb('IMPROVEMENT PROPOSALS', 'USULAN PERBAIKAN')}</p><h1>{tb('Recommendations', 'Rekomendasi')}</h1><p className="muted">{tb('Evidence-grounded improvement proposals with source links and staff-review controls.', 'Usulan perbaikan berbasis bukti dengan tautan sumber dan kontrol peninjauan staf.')}</p></div>
            <span className="taskb-preview-chip">{tb('Design preview', 'Pratinjau desain')}</span>
          </div>
          <div className="taskb-preview-banner">
            <span className="taskb-preview-mark">i</span>
            <div><b>{tb('Visual design only — recommendation generation and review are not connected.', 'Desain visual saja — pembuatan dan peninjauan rekomendasi belum terhubung.')}</b><p>{tb('This is an illustrative draft. The actual workflow must use approved Task A findings, calculated IPA results, and retrieved passages from authorized university documents.', 'Ini adalah draf ilustratif. Alur sebenarnya harus menggunakan temuan Task A yang disetujui, hasil IPA yang dihitung, dan kutipan dari dokumen universitas yang diizinkan.')}</p></div>
          </div>
          <div className="taskb-recommendation-layout">
            <Panel title={tb('Draft improvement recommendation', 'Draf rekomendasi perbaikan')}>
              <div className="taskb-recommendation-card">
                <div className="taskb-recommendation-top"><span className="status pending">{tb('Draft', 'Draf')}</span><small>R-001 · {tb('Illustrative example', 'Contoh ilustratif')}</small></div>
                <h2>{tb('Improve academic-letter processing transparency', 'Tingkatkan transparansi proses surat akademik')}</h2>
                <p>{tb('Review the academic-letter processing workflow, measure processing time against the applicable service standard, clarify expected completion times, and provide students with status updates.', 'Tinjau alur pemrosesan surat akademik, ukur waktu pemrosesan berdasarkan standar layanan yang berlaku, perjelas estimasi penyelesaian, dan berikan pembaruan status kepada mahasiswa.')}</p>
                <h3>{tb('Suggested actions', 'Tindakan yang disarankan')}</h3>
                <ol><li>{tb('Map the current academic-letter request and approval steps.', 'Petakan tahapan pengajuan dan persetujuan surat akademik saat ini.')}</li><li>{tb('Measure actual processing time against the verified service standard.', 'Ukur waktu pemrosesan aktual berdasarkan standar layanan yang telah diverifikasi.')}</li><li>{tb('Publish consistent completion-time information across service channels.', 'Publikasikan informasi waktu penyelesaian yang konsisten di seluruh kanal layanan.')}</li><li>{tb('Provide a clear status-update mechanism for students.', 'Sediakan mekanisme pembaruan status yang jelas bagi mahasiswa.')}</li></ol>
              </div>
              <div className="taskb-staff-actions"><b>{tb('Staff review controls', 'Kontrol peninjauan staf')}</b><p>{tb('These controls are shown for layout purposes and are not active.', 'Kontrol ini ditampilkan untuk kebutuhan desain dan belum aktif.')}</p><div className="actions"><button className="primary" disabled>{tb('Approve recommendation', 'Setujui rekomendasi')}</button><button className="secondary" disabled>{tb('Request revision', 'Minta revisi')}</button><button className="danger" disabled>{tb('Reject', 'Tolak')}</button></div></div>
            </Panel>
            <Panel title={tb('Evidence and decision trace', 'Bukti dan jejak keputusan')}>
              <div className="taskb-trace-item"><small>{tb('Approved Task A finding', 'Temuan Task A yang disetujui')}</small><b>F-001 · Long processing time</b><span>FB-001 · FB-002</span></div>
              <div className="taskb-trace-item"><small>{tb('IPA priority', 'Prioritas IPA')}</small><b>Service speed · {tb('Concentrate Here', 'Prioritas utama')}</b><span>{tb('Importance 4.8 · Performance 2.9 · Gap −1.9', 'Kepentingan 4.8 · Kinerja 2.9 · Gap −1.9')}</span></div>
              <div className="taskb-trace-item"><small>{tb('Institutional document', 'Dokumen institusi')}</small><b>SOP-AKD-02 · Section 4.2</b><span>{tb('Illustrative passage only · Source verification required', 'Hanya kutipan ilustratif · Perlu verifikasi sumber')}</span></div>
              <div className="taskb-trace-item"><small>{tb('Review status', 'Status peninjauan')}</small><b><span className="status pending">{tb('Awaiting staff review', 'Menunggu peninjauan staf')}</span></b><span>{tb('No staff decision has been recorded.', 'Belum ada keputusan staf yang dicatat.')}</span></div>
            </Panel>
          </div>
        </>}      </section>
    </main>
  </div>;
}

