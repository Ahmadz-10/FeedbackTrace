'use client';

import type { Language } from '@/lib/i18n';

export function FormBuilderWorkspace({ language }: { language: Language }) {
  const copy = language === 'id' ? {
    eyebrow: 'STUDENT 1 · ADAPTIVE FORM GENERATION',
    title: 'Adaptive Feedback Forms',
    description: 'Ruang kerja untuk membuat formulir umum dan pertanyaan diagnostik lanjutan berdasarkan temuan yang telah disetujui.',
    noticeTitle: 'Form generation module is a development scaffold',
    notice: 'Pembuatan formulir dengan AI, publikasi, segmentasi responden, dan distribusi belum diaktifkan. Halaman ini menetapkan struktur kerja Student 1 dan akan dihubungkan melalui kontrak bersama.',
    initial: 'Form 1 · Initial Survey',
    initialDescription: 'Satu formulir umum untuk mengumpulkan skor dan komentar terbuka tentang pengalaman layanan.',
    followup: 'Form 2 · Adaptive Follow-up',
    followupDescription: 'Maksimal tiga formulir diagnostik yang dibuat berdasarkan masalah dan kelompok responden yang relevan.',
    groups: 'Respondent Groups',
    groupsDescription: 'Kriteria kelompok diusulkan dari temuan, kemudian diperiksa oleh aturan sistem dan admin.',
    affected: 'Affected Students',
    affectedDescription: 'Mengalami masalah layanan secara langsung.',
    unaffected: 'Unaffected Users',
    unaffectedDescription: 'Menggunakan layanan yang sama tetapi tidak mengalami masalah.',
    potentially: 'Potentially Affected Students',
    potentiallyDescription: 'Memiliki konteks penggunaan yang relevan dan berpotensi terdampak.',
    resolved: 'Previously Resolved Cases',
    resolvedDescription: 'Pernah mengalami masalah yang telah diselesaikan.',
    pending: 'Planned · Not connected',
    constraints: 'Demo scope: 1 Form 1 · up to 3 follow-up forms · 3–4 respondent groups.'
  } : {
    eyebrow: 'STUDENT 1 · ADAPTIVE FORM GENERATION',
    title: 'Adaptive Feedback Forms',
    description: 'Workspace for creating a general survey and diagnostic follow-up questions from approved findings.',
    noticeTitle: 'Form generation module is a development scaffold',
    notice: 'AI form generation, publishing, respondent segmentation and distribution are not active yet. This page establishes Student 1’s workspace and will connect through the shared contract.',
    initial: 'Form 1 · Initial Survey',
    initialDescription: 'One general form to collect service-experience ratings and open-text comments.',
    followup: 'Form 2 · Adaptive Follow-up',
    followupDescription: 'Up to three diagnostic forms generated from identified issues and relevant respondent groups.',
    groups: 'Respondent Groups',
    groupsDescription: 'Groups are proposed from findings, then checked by deterministic system rules and staff approval.',
    affected: 'Affected Students',
    affectedDescription: 'Experienced the service issue directly.',
    unaffected: 'Unaffected Users',
    unaffectedDescription: 'Used the same service but did not experience the issue.',
    potentially: 'Potentially Affected Students',
    potentiallyDescription: 'Have a relevant usage context and may be affected.',
    resolved: 'Previously Resolved Cases',
    resolvedDescription: 'Previously experienced an issue that has been resolved.',
    pending: 'Planned · Not connected',
    constraints: 'Demo scope: 1 Form 1 · up to 3 follow-up forms · 3–4 respondent groups.'
  };
  const groups = [
    { name: copy.affected, description: copy.affectedDescription },
    { name: copy.unaffected, description: copy.unaffectedDescription },
    { name: copy.potentially, description: copy.potentiallyDescription },
    { name: copy.resolved, description: copy.resolvedDescription },
  ];
  return <>
    <div className="page-heading">
      <div><p className="eyebrow">{copy.eyebrow}</p><h1>{copy.title}</h1><p className="muted">{copy.description}</p></div>
    </div>
    <div className="taskb-preview-banner">
      <span className="taskb-preview-mark">i</span>
      <div><b>{copy.noticeTitle}</b><p>{copy.notice}</p></div>
    </div>
    <div className="taskb-ipa-grid">
      <section className="panel">
        <header><h2>{copy.initial}</h2></header>
        <div className="panel-content">
          <p>{copy.initialDescription}</p>
          <div className="taskb-gate-item"><span className="status pending">{copy.pending}</span><b>General service experience</b><small>Indicators, rating scale and open-text prompts will be defined in Segment 1.</small></div>
        </div>
      </section>
      <section className="panel">
        <header><h2>{copy.followup}</h2></header>
        <div className="panel-content">
          <p>{copy.followupDescription}</p>
          <div className="taskb-gate-grid">
            {['Form 2A', 'Form 2B', 'Form 2C'].map((form) => <div className="taskb-gate-item" key={form}><span className="status pending">{copy.pending}</span><b>{form}</b><small>Diagnostic form placeholder</small></div>)}
          </div>
        </div>
      </section>
    </div>
    <section className="panel">
      <header><h2>{copy.groups}</h2></header>
      <div className="panel-content">
        <p className="muted">{copy.groupsDescription}</p>
        <div className="taskb-gate-grid">
          {groups.map((group) => <div className="taskb-gate-item" key={group.name}><b>{group.name}</b><small>{group.description}</small></div>)}
        </div>
        <p className="taskb-footnote">{copy.constraints}</p>
      </div>
    </section>
  </>;
}
