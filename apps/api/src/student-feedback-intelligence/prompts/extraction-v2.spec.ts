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

  it('guides evidence toward concise, complete source excerpts', () => {
    expect(prompt).toContain('Prefer the shortest complete contiguous phrase or clause');
    expect(prompt).toContain('do not include unrelated trailing context');
    expect(prompt).toContain('Never paraphrase, normalize spelling, or add words that are not in the source.');
  });

  it('explains when information consistency and availability may both apply', () => {
    expect(prompt).toContain('Use information_consistency when information or announcements conflict');
    expect(prompt).toContain('Add service_availability as well only when the comment also describes an actual mismatch');
  });
});
