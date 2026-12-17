import type { ReactNode } from 'react';
import { translate, translateToken, type Language } from '@/lib/i18n';

export function Pagination({ page, totalPages, total, onChange, language = 'en' }: {
  page: number; totalPages: number; total: number; onChange: (page: number) => void; language?: Language;
}) {
  return <div className="pagination">
    <small>{total.toLocaleString(language === 'id' ? 'id-ID' : 'en-US')} {translate('records', language)} · {translate('page', language)} {page} {translate('of', language)} {Math.max(1, totalPages)}</small>
    <div><button disabled={page <= 1} onClick={() => onChange(page - 1)}>{translate('previous', language)}</button><button disabled={page >= totalPages} onClick={() => onChange(page + 1)}>{translate('next', language)}</button></div>
  </div>;
}

export function Stat({ label, value, language = 'en' }: { label: string; value: number; language?: Language }) {
  return <article className="stat-card"><span>{label}</span><strong>{value.toLocaleString(language === 'id' ? 'id-ID' : 'en-US')}</strong></article>;
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="panel"><header><h2>{title}</h2></header><div className="panel-content">{children}</div></section>;
}

type BatchTableRow = { id: number; batchCode: string; title: string | null; status: string; _count: { records: number; findings: number } };

export function BatchTable<T extends BatchTableRow>({ batches, onSelect, onDelete, language = 'en' }: {
  batches: T[];
  onSelect: (batch: T) => void;
  onDelete: (batch: T) => void;
  language?: Language;
}) {
  if (!batches.length) return <p className="muted">{translate('noBatches', language)}</p>;
  return <div className="table-wrap"><table><thead><tr><th>{language === 'id' ? 'Kumpulan' : 'Batch'}</th><th>{translate('feedbackRecords', language)}</th><th>{translate('consolidatedFindings', language)}</th><th>{translate('status', language)}</th><th></th></tr></thead><tbody>
    {batches.map((batch) => <tr key={batch.id}><td><b>{batch.title || batch.batchCode}</b><small>{batch.batchCode}</small></td><td>{batch._count.records}</td><td>{batch._count.findings}</td><td><span className={'status ' + batch.status}>{translateToken(batch.status, language)}</span></td><td><button className="link-button" onClick={() => onSelect(batch)}>{language === 'id' ? 'Buka kumpulan' : 'Open batch'}</button>{!['queueing', 'pending', 'processing'].includes(batch.status) && <button className="link-button delete-link" onClick={() => onDelete(batch)}>{translate('deleteBatch', language)}</button>}</td></tr>)}
  </tbody></table></div>;
}

type FindingTableRow = { id: number; findingCode: string; issueTitle: string; aspectCode: string; reviewStatus: string; uniqueFeedbackCount: number };

export function FindingTable<T extends FindingTableRow>({ findings, onSelect, language = 'en' }: {
  findings: T[];
  onSelect: (finding: T) => void;
  language?: Language;
}) {
  if (!findings.length) return <p className="muted">{translate('noFindings', language)}</p>;
  return <div className="table-wrap"><table><thead><tr><th>{translate('consolidatedFindings', language)}</th><th>{translate('aspect', language)}</th><th>{translate('support', language)}</th><th>{translate('reviewStatus', language)}</th><th></th></tr></thead><tbody>
    {findings.map((finding) => <tr key={finding.id}><td><b>{finding.issueTitle}</b><small>{finding.findingCode}</small></td><td>{translateToken(finding.aspectCode, language)}</td><td>{finding.uniqueFeedbackCount} {translate('feedback', language)}</td><td><span className={'status ' + finding.reviewStatus}>{translateToken(finding.reviewStatus, language)}</span></td><td><button className="link-button" onClick={() => onSelect(finding)}>{language === 'id' ? 'Lihat / tinjau' : 'View / review'}</button></td></tr>)}
  </tbody></table></div>;
}
