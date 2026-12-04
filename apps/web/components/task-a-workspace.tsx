import type { ReactNode } from 'react';

export function Pagination({ page, totalPages, total, onChange }: { page: number; totalPages: number; total: number; onChange: (page: number) => void }) {
  return <div className="pagination">
    <small>{total.toLocaleString()} records · Page {page} of {Math.max(1, totalPages)}</small>
    <div><button disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button><button disabled={page >= totalPages} onClick={() => onChange(page + 1)}>Next</button></div>
  </div>;
}

export function Stat({ label, value }: { label: string; value: number }) {
  return <article className="stat-card"><span>{label}</span><strong>{value.toLocaleString()}</strong></article>;
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="panel"><header><h2>{title}</h2></header><div className="panel-content">{children}</div></section>;
}

type BatchTableRow = { id: number; batchCode: string; title: string | null; status: string; _count: { records: number; findings: number } };

export function BatchTable<T extends BatchTableRow>({ batches, onSelect, onDelete }: {
  batches: T[];
  onSelect: (batch: T) => void;
  onDelete: (batch: T) => void;
}) {
  if (!batches.length) return <p className="muted">No batches have been imported yet.</p>;
  return <div className="table-wrap"><table><thead><tr><th>Batch</th><th>Records</th><th>Findings</th><th>Status</th><th></th></tr></thead><tbody>
    {batches.map((batch) => <tr key={batch.id}><td><b>{batch.title || batch.batchCode}</b><small>{batch.batchCode}</small></td><td>{batch._count.records}</td><td>{batch._count.findings}</td><td><span className={'status ' + batch.status}>{batch.status.replaceAll('_', ' ')}</span></td><td><button className="link-button" onClick={() => onSelect(batch)}>Open batch</button>{!['queueing', 'pending', 'processing'].includes(batch.status) && <button className="link-button delete-link" onClick={() => onDelete(batch)}>Delete</button>}</td></tr>)}
  </tbody></table></div>;
}

type FindingTableRow = { id: number; findingCode: string; issueTitle: string; aspectCode: string; reviewStatus: string; uniqueFeedbackCount: number };

export function FindingTable<T extends FindingTableRow>({ findings, onSelect }: {
  findings: T[];
  onSelect: (finding: T) => void;
}) {
  if (!findings.length) return <p className="muted">No findings available yet.</p>;
  return <div className="table-wrap"><table><thead><tr><th>Finding</th><th>Aspect</th><th>Support</th><th>Review</th><th></th></tr></thead><tbody>
    {findings.map((finding) => <tr key={finding.id}><td><b>{finding.issueTitle}</b><small>{finding.findingCode}</small></td><td>{finding.aspectCode}</td><td>{finding.uniqueFeedbackCount} feedback</td><td><span className={'status ' + finding.reviewStatus}>{finding.reviewStatus.replaceAll('_', ' ')}</span></td><td><button className="link-button" onClick={() => onSelect(finding)}>View / review</button></td></tr>)}
  </tbody></table></div>;
}
