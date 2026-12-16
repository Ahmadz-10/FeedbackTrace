import { describe, expect, it } from 'vitest';
import { buildStudentFeedbackIntelligenceExtractionPrompt } from './extraction-v2.js';

describe('Student 2 extraction prompt guidance', () => {
  const prompt = buildStudentFeedbackIntelligenceExtractionPrompt({
    maxAspects: 5,
    allowProposedAspects: false,
  });

  it('distinguishes staff professionalism from staff responsiveness', () => {
    expect(prompt).toContain('Friendliness or helpful manner alone is not evidence of responsiveness.');
    expect(prompt).toContain('Petugas belum membalas pertanyaan saya');
  });

  it('distinguishes digital service usability from service availability', () => {
    expect(prompt).toContain('Portal akademik sering gagal dibuka');
    expect(prompt).toContain('Do not label every technical access problem as general service availability.');
  });

  it('does not infer a physical access problem from an information mismatch', () => {
    expect(prompt).toContain('A schedule or information mismatch alone does not establish hard_to_access.');
    expect(prompt).toContain('"Jadwal layanan tidak sesuai dengan informasi yang diumumkan" supports conflicting_information');
    expect(prompt).toContain('Choose the smallest set of reason categories that is directly supported by the comment.');
  });

  it('requires each additional reason to have direct evidence', () => {
    expect(prompt).toContain('Every reason category must be supported by its own clear evidence');
    expect(prompt).toContain('do not infer an additional cause');
  });

  it('guides evidence toward concise, complete source excerpts', () => {
    expect(prompt).toContain('Evidence should be the shortest complete proposition');
    expect(prompt).toContain('Proses layanan selesai dengan cepat');
    expect(prompt).toContain('Petunjuk pengajuan mudah dipahami');
    expect(prompt).toContain('Petugas melayani dengan ramah dan membantu');
    expect(prompt).toContain('Keep a condition or context phrase when it materially explains the issue');
  });

  it('avoids incidental context and overlapping duplicate quotations', () => {
    expect(prompt).toContain('Exclude generic task introductions or incidental time phrases');
    expect(prompt).toContain('Do not return duplicate or overlapping quotes');
  });

  it('requires exact contiguous source text', () => {
    expect(prompt).toContain('Never paraphrase, normalize spelling, or add words that are not in the source.');
  });

  it('assigns both aspects when an announced service schedule is inconsistent', () => {
    expect(prompt).toContain('assign BOTH information_consistency and service_availability');
    expect(prompt).toContain('Jadwal layanan tidak sesuai dengan informasi yang diumumkan');
    expect(prompt).toContain('Do not require the comment to additionally say that the counter was closed');
    expect(prompt).toContain('A neutral statement of an opening time without a stated mismatch supports service_availability only.');
  });

  it('requires a final minimality pass while preserving meaningful context', () => {
    expect(prompt).toContain('Perform a mandatory minimality pass on every evidence quote');
    expect(prompt).toContain('setelah mencoba layanan secara daring');
    expect(prompt).toContain('pada hari kerja biasa');
    expect(prompt).toContain('Preserve a context phrase such as "setelah perkuliahan"');
    expect(prompt).toContain('Jam layanan mudah dijangkau setelah perkuliahan".');
  });
});
