'use client';

import { type FormEvent, useEffect, useState } from 'react';
import { api, getToken, setToken } from '@/lib/api';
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
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [page, setPage] = useState<'overview' | 'batches' | 'batch-detail' | 'findings' | 'ipa'>('overview');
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
  const [importance, setImportance] = useState('4');
  const [performance, setPerformance] = useState('3');
  const [aspect, setAspect] = useState('service_speed');
  const [ipaResult, setIpaResult] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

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
    loadWorkspace().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Unable to load workspace.'));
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
      setError(reason instanceof Error ? reason.message : 'Sign in failed.');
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
      setError(reason instanceof Error ? reason.message : 'Unable to load batch details.');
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
      setError(reason instanceof Error ? reason.message : 'Unable to load finding details.');
    } finally { setLoading(false); }
  }

  async function importBatch(event: FormEvent) {
    event.preventDefault();
    if (!csv) { setError('Select a CSV file first.'); return; }
    if (csv.size > 10 * 1024 * 1024) { setError('The CSV file must be 10 MB or smaller.'); return; }
    setLoading(true); setError(''); setMessage('');
    try {
      const form = new FormData();
      form.set('file', csv);
      if (batchTitle) form.set('title', batchTitle);
      form.set('source', 'csv_import');
      const result = await api<{ batchCode: string; feedbackCount: number; status: string; queueError?: string }>('/api/v1/task-a/batches', { method: 'POST', body: form });
      setMessage(result.status === 'failed'
        ? 'Imported ' + result.feedbackCount + ' feedback records into batch ' + result.batchCode + ', but analysis was not queued. Open the batch and retry. ' + (result.queueError ?? '')
        : 'Imported ' + result.feedbackCount + ' feedback records. Analysis is queued for batch ' + result.batchCode + '.');
      setCsv(null); setBatchTitle('');
      await loadWorkspace({ batchPage: 1 });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'CSV import failed.');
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
      setMessage('Finding ' + selectedFinding.findingCode + ' updated: ' + action + '.');
      setSelectedFinding(null);
      await loadWorkspace({ findingPage: 1 });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Review failed.');
    } finally { setLoading(false); }
  }

  async function retryBatch(batchId: number) {
    setLoading(true); setError(''); setMessage('');
    try {
      const result = await api<{ jobId: string; alreadyQueued?: boolean }>('/api/v1/task-a/batches/' + batchId + '/analyze', { method: 'POST' });
      setMessage(result.alreadyQueued ? 'Analysis is already queued for this batch.' : 'Analysis has been queued again.');
      await loadWorkspace();
      const detail = await api<BatchDetails>('/api/v1/task-a/batches/' + batchId + '/results');
      setSelectedBatch(detail);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to queue batch analysis.');
    } finally { setLoading(false); }
  }

  async function deleteBatch(batch: Batch) {
    const confirmed = window.confirm(
      'Permanently delete batch ' + batch.batchCode + '? This also removes its imported feedback records, analysis results, evidence, and findings. This cannot be undone.',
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
      setMessage(
        'Deleted batch ' + batch.batchCode + ', including ' +
        result.deletedRecords + ' feedback records and ' +
        result.deletedFindings + ' findings.',
      );
      await loadWorkspace({ batchPage: 1 });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to delete batch.');
    } finally { setLoading(false); }
  }

  async function calculateIpa(event: FormEvent) {
    event.preventDefault(); setLoading(true); setError('');
    try {
      const result = await api('/api/v1/task-b/calculate-ipa', {
        method: 'POST',
        body: JSON.stringify({ responses: [{ aspectCode: aspect, importance: Number(importance), performance: Number(performance) }] }),
      });
      setIpaResult(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'IPA calculation failed.');
    } finally { setLoading(false); }
  }

  if (!token || !user) {
    return <main className="login-shell">
      <section className="login-intro">
        <div className="login-brand"><span className="brand-mark"><BrandGlyph /></span><span>Feedback<strong>Trace</strong></span></div>
        <p className="eyebrow">FROM STUDENT VOICES TO BETTER CAMPUS SERVICES</p>
        <h1>Listen. Understand. <span>Improve.</span></h1>
        <p>Turn student feedback into structured insight, evidence-backed findings, and clearer service priorities.</p>
        <div className="login-steps">
          <span><b>01</b> Analyze feedback</span>
          <span><b>02</b> Review evidence</span>
          <span><b>03</b> Prioritize action</span>
        </div>
      </section>
      <form className="login-card" onSubmit={login}>
        <div className="login-card-heading"><span className="brand-mark"><BrandGlyph /></span><div><p className="eyebrow">STAFF WORKSPACE</p><h2>Welcome back</h2></div></div>
        <p className="muted">Sign in with an authorized staff account to access the FeedbackTrace workspace.</p>
        {error && <div className="alert error">{error}</div>}
        <label>Email<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <button className="primary full" disabled={loading}>{loading ? 'Signing in…' : 'Sign in to FeedbackTrace'}</button>
        <small className="muted">Create the first staff account with the documented seed command.</small>
      </form>
    </main>;
  }

  const pageTitle = page === 'overview' ? 'Dashboard'
    : page === 'batches' ? 'Kotak Masukan'
    : page === 'findings' ? 'Analisis Feedback'
    : page === 'ipa' ? 'Prioritas Layanan'
    : 'Detail Kotak Masukan';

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
    const label = finding.aspectCode.replaceAll('_', ' ');
    counts.set(label, (counts.get(label) ?? 0) + 1);
    return counts;
  }, new Map<string, number>()).entries()).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const maxAspectCount = Math.max(1, ...aspectCounts.map(([, count]) => count));

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setPage('overview'); }}>
        <span className="brand-mark"><BrandGlyph /></span>
        <span><b>Feedback<span>Trace</span></b><small>STUDENT FEEDBACK INTELLIGENCE</small></span>
      </a>
      <p className="nav-label">MENU UTAMA</p>
      {(['overview', 'batches', 'findings', 'ipa'] as const).map((item) =>
        <button key={item} className={'nav-item ' + (page === item || (item === 'batches' && page === 'batch-detail') ? 'active' : '')}
          onClick={() => { setPage(item); setSelectedFinding(null); setSelectedBatch(null); }}>
          {({ overview: 'Dashboard', batches: 'Kotak Masukan', findings: 'Analisis Feedback', ipa: 'Prioritas Layanan' } as const)[item]}
        </button>)}
      <div className="sidebar-note"><span className="sidebar-note-dot" /><div><b>FeedbackTrace AI</b><small>Evidence-led campus improvement</small></div></div>
      <div className="sidebar-bottom"><div><b>{user.name}</b><small>{user.role}</small></div><button className="quiet" onClick={logout}>Sign out</button></div>
    </aside>
    <main className="main">
      <header className="topbar">
        <div className="breadcrumbs"><span>FeedbackTrace</span><b>/</b><strong>{pageTitle}</strong></div>
        <div className="topbar-user"><span className="user-avatar">{user.name.slice(0, 1).toUpperCase()}</span><span className="user-label">{user.email}</span></div>
      </header>
      <section className="content">
        {message && <div className="alert success">{message}</div>}
        {error && <div className="alert error">{error}</div>}
        {page === 'overview' && <>
          <section className="welcome-banner">
            <div className="welcome-copy">
              <p className="eyebrow">STUDENT FEEDBACK INTELLIGENCE</p>
              <h1>Are student voices turning into meaningful improvements?</h1>
              <p>FeedbackTrace transforms student input into structured insight and evidence-backed recommendations for better campus services.</p>
              <button className="primary" onClick={() => setPage('batches')}>Import student feedback <span aria-hidden="true">→</span></button>
            </div>
            <div className="welcome-visual" aria-hidden="true"><div className="welcome-orbit orbit-one" /><div className="welcome-orbit orbit-two" /><div className="welcome-bubble"><span /><span /><span /></div><div className="welcome-spark">✦</div></div>
          </section>

          <div className="overview-section-heading"><div><p className="eyebrow">WORKSPACE SNAPSHOT</p><h2>Feedback at a glance</h2></div><span className="live-indicator">Live workspace data</span></div>
          <div className="stat-grid overview-stats">
            <Stat label="Total batches" value={stats.batches} />
            <Stat label="Total feedback" value={stats.feedbackRecords} />
            <Stat label="Consolidated findings" value={stats.findings} />
            <Stat label="Awaiting staff review" value={stats.pendingReview} />
          </div>

          <div className="analytics-grid">
            <section className="analytics-card">
              <header><div><p className="eyebrow">SENTIMENT OVERVIEW</p><h2>Student sentiment</h2></div><span className="chart-context">Loaded findings</span></header>
              <div className="sentiment-layout">
                <div className="donut-chart" style={{ background: sentimentBackground }}><div className="donut-hole"><strong>{sentimentTotal.toLocaleString()}</strong><span>mentions</span></div></div>
                <div className="sentiment-legend">
                  <div><i className="legend-dot positive" /><span>Positive</span><b>{sentimentTotals.positive.toLocaleString()}</b></div>
                  <div><i className="legend-dot neutral" /><span>Neutral</span><b>{sentimentTotals.neutral.toLocaleString()}</b></div>
                  <div><i className="legend-dot negative" /><span>Negative</span><b>{sentimentTotals.negative.toLocaleString()}</b></div>
                </div>
              </div>
              <p className="chart-footnote">Aggregated from the findings currently loaded in this workspace, not the entire feedback archive.</p>
            </section>
            <section className="analytics-card">
              <header><div><p className="eyebrow">SERVICE THEMES</p><h2>Most represented aspects</h2></div><span className="chart-context">Current page</span></header>
              {aspectCounts.length ? <div className="aspect-chart">{aspectCounts.map(([label, count]) =>
                <div className="aspect-bar-row" key={label}>
                  <span title={label}>{label}</span><div className="aspect-track"><div className="aspect-bar" style={{ width: (count / maxAspectCount * 100) + '%' }} /></div><b>{count}</b>
                </div>)}</div> : <p className="empty-chart">No service aspects are available yet. Import feedback to start building insights.</p>}
              <p className="chart-footnote">Counts show findings on the currently loaded page.</p>
            </section>
          </div>

          <div className="overview-section-heading workflow-heading"><div><p className="eyebrow">FROM FEEDBACK TO ACTION</p><h2>How FeedbackTrace works</h2></div></div>
          <div className="workflow-grid">
            <button className="workflow-card" onClick={() => setPage('batches')}>
              <span className="workflow-number">01</span><span className="workflow-icon speech-icon">•••</span>
              <b>Analyze feedback</b><p>AI identifies service aspects, sentiment, and the reasons behind student feedback.</p>
              <span className="workflow-task task-a">Task A · Student Feedback Intelligence</span>
            </button>
            <button className="workflow-card" onClick={() => setPage('ipa')}>
              <span className="workflow-number">02</span><span className="workflow-icon chart-icon">↗</span>
              <b>Prioritize service issues</b><p>Importance–Performance Analysis helps identify which service aspects need attention first.</p>
              <span className="workflow-task task-b">Task B · Service Quality Prioritization</span>
            </button>
            <button className="workflow-card" onClick={() => setPage('ipa')}>
              <span className="workflow-number">03</span><span className="workflow-icon idea-icon">✦</span>
              <b>Develop recommendations</b><p>Use validated findings and relevant service documents to guide improvement decisions.</p>
              <span className="workflow-task task-b">Task B · Decision Intelligence</span>
            </button>
          </div>

          <section className="value-strip">
            <h2>Why FeedbackTrace?</h2>
            <div><b>Understand student voices</b><span>Structured feedback insight</span></div>
            <div><b>Preserve original evidence</b><span>Traceable source comments</span></div>
            <div><b>Set service priorities</b><span>Focus on important issues</span></div>
            <div><b>Support better decisions</b><span>Clearer improvement direction</span></div>
          </section>

          <Panel title="Latest feedback batches"><BatchTable batches={batches.slice(0, 6)} onSelect={openBatch} onDelete={deleteBatch} /></Panel>
          <Panel title="Recent consolidated findings"><FindingTable findings={findings.slice(0, 6)} onSelect={openFinding} /></Panel>
        </>}
        {page === 'batches' && <>
          <div className="page-heading"><div><p className="eyebrow">TASK A · INPUT & PROCESSING</p><h1>Feedback batches</h1><p className="muted">Upload a CSV and queue NLP analysis in the background.</p></div></div>
          <Panel title="Import feedback CSV">
            <form className="import-form" onSubmit={importBatch}>
              <label>Batch title<input value={batchTitle} onChange={(e) => setBatchTitle(e.target.value)} placeholder="Student services · November 2026" /></label>
              <label>CSV file<input type="file" accept=".csv,text/csv" onChange={(e) => setCsv(e.target.files?.[0] ?? null)} required /></label>
              <p className="muted">Required: comment_text. Optional: feedback_id, question_id, submitted_at, language_hint. Missing feedback IDs are generated automatically; missing question IDs are marked unavailable. Maximum 10 MB and 5,000 rows.</p>
              <button className="primary" disabled={loading || !csv}>{loading ? 'Importing…' : 'Import and queue analysis'}</button>
            </form>
          </Panel>
          <Panel title="All batches">
            <div className="filter-row">
              <label>Search<input value={batchSearch} onChange={(e) => setBatchSearch(e.target.value)} placeholder="Batch code or title" /></label>
              <label>Status<select value={batchStatus} onChange={(e) => setBatchStatus(e.target.value)}><option value="">All statuses</option><option value="queueing">Queueing</option><option value="pending">Pending</option><option value="processing">Processing</option><option value="completed">Completed</option><option value="partially_completed">Partial</option><option value="failed">Failed</option></select></label>
              <button className="primary" disabled={loading} onClick={() => void loadWorkspace({ batchPage: 1 })}>Apply filters</button>
            </div>
            <BatchTable batches={batches} onSelect={openBatch} onDelete={deleteBatch} />
            <Pagination page={batchPage} totalPages={batchTotalPages} total={batchTotal} onChange={(next) => void loadWorkspace({ batchPage: next })} />
          </Panel>
        </>}
        {page === 'batch-detail' && selectedBatch && <>
          <div className="page-heading">
            <div><p className="eyebrow">TASK A · {selectedBatch.batchCode}</p><h1>{selectedBatch.title || selectedBatch.batchCode}</h1><p className="muted">Batch status: {selectedBatch.status}</p></div>
            <div className="actions">
              {['failed', 'partially_completed'].includes(selectedBatch.status) && <button className="primary" disabled={loading} onClick={() => retryBatch(selectedBatch.id)}>Retry analysis</button>}
              {!['queueing', 'pending', 'processing'].includes(selectedBatch.status) && <button className="danger" disabled={loading} onClick={() => void deleteBatch(selectedBatch)}>Delete batch</button>}
              <button onClick={() => { setSelectedBatch(null); setPage('batches'); }}>Back to batches</button>
            </div>
          </div>
          {selectedBatch.stats && <div className="progress-panel">
            <div className="progress-caption"><b>Analysis progress</b><span>{selectedBatch.stats.progressPercent ?? 0}%</span></div>
            <div className="progress-track"><div className="progress-fill" style={{ width: (selectedBatch.stats.progressPercent ?? 0) + '%' }} /></div>
            <small>{selectedBatch.stats.processedFeedbacks ?? 0} / {selectedBatch.stats.totalFeedbacks ?? selectedBatch.records.length} records processed</small>
            {selectedBatch.errorMessage && <p className="muted">{selectedBatch.errorMessage}</p>}
          </div>}
          <div className="stat-grid">
            <Stat label="Feedback records" value={selectedBatch.records.length} />
            <Stat label="Consolidated findings" value={selectedBatch.findings.length} />
            <Stat label="Analyzed" value={selectedBatch.records.filter((record) => record.analysis?.status === 'analyzed').length} />
            <Stat label="Failed / skipped" value={selectedBatch.records.filter((record) => ['failed', 'skipped'].includes(record.analysis?.status ?? '')).length} />
          </div>
          <Panel title="Original feedback and analysis evidence">
            {selectedBatch.records.map((record) => <article className="feedback-detail" key={record.id}>
              <div className="evidence-heading"><b>{record.feedbackId}{record.feedbackIdGenerated ? ' · generated' : ''}</b><span>{record.questionId ?? 'Question not supplied'}</span><span className={'status ' + (record.analysis?.status ?? 'pending')}>{record.analysis?.status ?? 'pending'}</span></div>
              <p className="source-comment">{record.commentText || '[Empty comment]'}</p>
              {record.analysis?.errorMessage && <p className="muted">{record.analysis.errorMessage}</p>}
              {record.analysis?.aspectMentions.map((mention, index) => <div className="mention-detail" key={record.id + '-' + index}>
                <div className="evidence-heading"><b>{mention.proposedAspectLabel || mention.aspectCode}</b><span>{mention.sentiment}</span><span>{mention.reasonCategory}</span></div>
                <p className="muted">{mention.reasonDescription || 'No reason description returned.'}</p>
                {mention.evidence.map((item, evidenceIndex) => <blockquote className="evidence-quote" key={evidenceIndex}>
                  “{item.quote}” <small>{item.status} · {item.startChar ?? '—'}–{item.endChar ?? '—'}</small>
                </blockquote>)}
              </div>)}
            </article>)}
          </Panel>
        </>}
        {page === 'findings' && <>
          <div className="page-heading"><div><p className="eyebrow">TASK A · HUMAN VALIDATION</p><h1>Finding review</h1><p className="muted">Only approved findings are eligible for the Task B handoff.</p></div></div>
          {selectedFinding && <Panel title={selectedFinding.findingCode}>
            <h3>{selectedFinding.issueTitle}</h3><p>{selectedFinding.issueSummary}</p>
            <p className="muted">Aspect: {selectedFinding.aspectCode} · Support: {selectedFinding.uniqueFeedbackCount} feedback / {selectedFinding.mentionCount} mentions</p>
            <div className="evidence-heading">{Object.entries(selectedFinding.sentimentDistribution ?? {}).map(([label, count]) => <span key={label}>{label}: {count}</span>)}</div>
            {selectedFinding.minorityViews?.length > 0 && <div className="detail-list"><b>Minority views</b>{selectedFinding.minorityViews.map((view, index) => <p key={index} className="muted">{view.feedback_id || 'Feedback'} · {view.sentiment || 'different view'} · {view.summary || 'Alternative view retained.'}</p>)}</div>}
            <div className="detail-list"><b>Supporting original feedback</b>
              {selectedFinding.feedbackLinks.map((link) => <article className="feedback-detail" key={link.feedbackRecord.id}>
                <div className="evidence-heading"><b>{link.feedbackRecord.feedbackId}{link.feedbackRecord.feedbackIdGenerated ? ' · generated' : ''}</b><span>{link.feedbackRecord.questionId ?? 'Question not supplied'}</span></div>
                <p className="source-comment">{link.feedbackRecord.commentText}</p>
                {link.feedbackRecord.analysis?.aspectMentions.flatMap((mention) => mention.evidence).map((item, index) =>
                  <blockquote className="evidence-quote" key={index}>“{item.quote}” <small>{item.status}</small></blockquote>)}
              </article>)}
            </div>
            {selectedFinding.reviewStatus === 'pending_review' ? <>
              <div className="import-form">
                <label>Edited issue title<input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} maxLength={255} /></label>
                <label>Edited issue summary<textarea value={editSummary} onChange={(e) => setEditSummary(e.target.value)} rows={3} maxLength={2000} /></label>
                <label>Staff note<textarea value={editNote} onChange={(e) => setEditNote(e.target.value)} rows={2} maxLength={2000} /></label>
              </div>
              <div className="actions">
                <button className="primary" disabled={loading || !editTitle.trim() || !editSummary.trim()} onClick={() => review('edit')}>Save edits</button>
                <button className="primary" disabled={loading} onClick={() => review('approve')}>Approve finding</button>
                <button className="danger" disabled={loading} onClick={() => review('reject')}>Reject finding</button>
                <button onClick={() => setSelectedFinding(null)}>Close</button>
              </div>
            </> : <p className="muted">This finding has already been reviewed. Review history: {selectedFinding.reviews.map((item) => item.action + ' by ' + (item.reviewer?.name ?? 'unknown reviewer')).join(' · ') || 'No actions recorded.'}</p>}
          </Panel>}
          <Panel title="Consolidated findings">
            <div className="filter-row">
              <label>Search<input value={findingSearch} onChange={(e) => setFindingSearch(e.target.value)} placeholder="Finding title, code or summary" /></label>
              <label>Review status<select value={findingStatus} onChange={(e) => setFindingStatus(e.target.value)}><option value="">All statuses</option><option value="pending_review">Pending review</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></label>
              <label>Aspect<input value={findingAspect} onChange={(e) => setFindingAspect(e.target.value)} placeholder="e.g. service_speed" /></label>
              <button className="primary" disabled={loading} onClick={() => void loadWorkspace({ findingPage: 1 })}>Apply filters</button>
            </div>
            <FindingTable findings={findings} onSelect={openFinding} />
            <Pagination page={findingPage} totalPages={findingTotalPages} total={findingTotal} onChange={(next) => void loadWorkspace({ findingPage: next })} />
          </Panel>
        </>}
        {page === 'ipa' && <>
          <div className="page-heading"><div><p className="eyebrow">TASK B · DECISION INTELLIGENCE</p><h1>Importance–Performance Analysis</h1><p className="muted">Calculate mean importance and performance scores by service aspect.</p></div></div>
          <Panel title="Calculate IPA">
            <form className="import-form" onSubmit={calculateIpa}>
              <label>Aspect code<input value={aspect} onChange={(e) => setAspect(e.target.value)} required /></label>
              <label>Importance (1–5)<input type="number" min="1" max="5" step="0.1" value={importance} onChange={(e) => setImportance(e.target.value)} /></label>
              <label>Performance (1–5)<input type="number" min="1" max="5" step="0.1" value={performance} onChange={(e) => setPerformance(e.target.value)} /></label>
              <button className="primary" disabled={loading}>Calculate IPA</button>
            </form>
            {ipaResult !== null && <pre className="result-json">{JSON.stringify(ipaResult, null, 2)}</pre>}
          </Panel>
        </>}
      </section>
    </main>
  </div>;
}

