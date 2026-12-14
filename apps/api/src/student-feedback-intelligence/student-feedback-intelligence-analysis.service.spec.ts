import { describe, expect, it, vi } from 'vitest';
import { StudentFeedbackIntelligenceAnalysisService } from './student-feedback-intelligence-analysis.service.js';
import { buildStudentFeedbackIntelligenceExtractionPrompt, STUDENT_FEEDBACK_INTELLIGENCE_PROMPT_FINGERPRINT } from './prompts/extraction-v2.js';

function createService(content: unknown) {
  const groq = {
    model: 'test-model',
    completeJson: vi.fn().mockResolvedValue({ content: typeof content === 'string' ? content : JSON.stringify(content), modelId: 'test-model' }),
  };
  return { service: new StudentFeedbackIntelligenceAnalysisService(groq as never), groq };
}

describe('Student 2 analysis extraction', () => {
  it('keeps evidence offsets aligned after length-preserving privacy redaction', async () => {
    const source = 'Email aliif@example.edu. Antrean di loket terlalu lama.';
    const quote = 'Antrean di loket terlalu lama.';
    const { service, groq } = createService({
      mentions: [{
        aspect_code: 'service_speed',
        sentiment: 'negative',
        reason_type: 'dissatisfaction_driver',
        reason_category: 'long_waiting_time',
        reason_description: 'Waktu tunggu terlalu lama.',
        evidence_quotes: [quote],
      }],
    });

    const result = await service.analyzeComment(source, { allowProposedAspects: false, maxAspects: 5 });
    expect(groq.completeJson).toHaveBeenCalledOnce();
    expect(groq.completeJson.mock.calls[0][1]).not.toContain('aliif@example.edu');
    expect(result.qualityFlags).toContain('sensitive_data_redacted');
    expect(result.mentions[0].evidence[0]).toMatchObject({
      quote, startChar: source.indexOf(quote), endChar: source.indexOf(quote) + quote.length, status: 'valid',
    });
  });

  it('rejects hallucinated evidence and marks the finding for review', async () => {
    const { service } = createService({
      mentions: [{
        aspect_code: 'service_speed',
        sentiment: 'negative',
        reason_type: 'dissatisfaction_driver',
        reason_category: 'long_waiting_time',
        evidence_quotes: ['The service took three hours.'],
      }],
    });
    const result = await service.analyzeComment('Antrean cukup lama.', { allowProposedAspects: false, maxAspects: 5 });
    expect(result.mentions[0].evidence[0].status).toBe('invalid');
    expect(result.qualityFlags).toContain('invalid_evidence');
  });

  it('drops unknown aspects unless proposed aspects are enabled', async () => {
    const content = { mentions: [{
      aspect_code: 'campus_parking',
      aspect_label: 'Parkir kampus',
      sentiment: 'negative',
      reason_type: 'dissatisfaction_driver',
      reason_category: 'other_reason',
      evidence_quotes: ['parkir penuh'],
    }] };
    const { service } = createService(content);
    const rejected = await service.analyzeComment('parkir penuh', { allowProposedAspects: false, maxAspects: 5 });
    expect(rejected.mentions).toHaveLength(0);
    expect(rejected.qualityFlags).toContain('unsupported_aspect_dropped');
  });

  it('limits evidence count and rejects malformed extraction output', async () => {
    const { service } = createService({ mentions: [{
      aspect_code: 'service_speed',
      sentiment: 'negative',
      reason_type: 'dissatisfaction_driver',
      reason_category: 'long_waiting_time',
      evidence_quotes: ['one', 'two', 'three', 'four'],
    }] });
    await expect(service.analyzeComment('one two three four', { allowProposedAspects: false, maxAspects: 5 }))
      .rejects.toThrow(/schema/);
  });
  it('validates evidence independently of quote order and deduplicates repeated quotes', async () => {
    const { service } = createService({ mentions: [{
      aspect_code: 'service_speed',
      sentiment: 'negative',
      reason_type: 'dissatisfaction_driver',
      reason_category: 'long_waiting_time',
      evidence_quotes: ['Baris kedua lambat.', 'Baris pertama lama.', 'Baris kedua lambat.'],
    }] });
    const source = 'Baris pertama lama. Baris kedua lambat.';
    const result = await service.analyzeComment(source, { allowProposedAspects: false, maxAspects: 5 });
    expect(result.mentions[0].evidence).toHaveLength(2);
    expect(result.mentions[0].evidence.map((item) => item.status)).toEqual(['valid', 'valid']);
  });

  it('distinguishes output truncation from unsupported aspect codes', async () => {
    const { service } = createService({ mentions: [
      { aspect_code: 'service_speed', sentiment: 'negative', reason_type: 'dissatisfaction_driver', reason_category: 'long_waiting_time', evidence_quotes: ['antrean'] },
      { aspect_code: 'staff_responsiveness', sentiment: 'negative', reason_type: 'dissatisfaction_driver', reason_category: 'slow_or_no_response', evidence_quotes: ['respon'] },
    ] });
    const result = await service.analyzeComment('antrean dan respon', { allowProposedAspects: false, maxAspects: 1 });
    expect(result.mentions).toHaveLength(1);
    expect(result.qualityFlags).toContain('max_aspects_reached');
    expect(result.qualityFlags).not.toContain('unsupported_aspect_dropped');
  });

  it('flags a sentiment and reason-type mismatch for staff review', async () => {
    const { service } = createService({ mentions: [{
      aspect_code: 'service_speed',
      sentiment: 'negative',
      reason_type: 'satisfaction_driver',
      reason_category: 'long_waiting_time',
      evidence_quotes: ['antrean lama'],
    }] });
    const result = await service.analyzeComment('antrean lama', { allowProposedAspects: false, maxAspects: 5 });
    expect(result.qualityFlags).toContain('reason_sentiment_mismatch');
  });

  it('extracts multiple aspects with sentiment assigned independently', async () => {
    const { service } = createService({ mentions: [
      { aspect_code: 'staff_professionalism', sentiment: 'positive', reason_type: 'satisfaction_driver',
        reason_category: 'helpful_professional_staff', evidence_quotes: ['Petugas ramah'] },
      { aspect_code: 'service_speed', sentiment: 'negative', reason_type: 'dissatisfaction_driver',
        reason_category: 'long_waiting_time', evidence_quotes: ['antrean lama'] },
    ] });
    const result = await service.analyzeComment('Petugas ramah, tetapi antrean lama.', {
      allowProposedAspects: false, maxAspects: 5,
    });
    expect(result.mentions).toHaveLength(2);
    expect(result.mentions.map((item) => [item.aspectCode, item.sentiment])).toEqual([
      ['staff_professionalism', 'positive'],
      ['service_speed', 'negative'],
    ]);
  });

  it('keeps neutral statements distinct from positive and negative sentiment', async () => {
    const { service } = createService({ mentions: [{
      aspect_code: 'service_availability', sentiment: 'neutral', reason_type: 'neutral_observation',
      reason_category: 'other_reason', evidence_quotes: ['Loket buka pukul delapan'],
    }] });
    const result = await service.analyzeComment('Loket buka pukul delapan.', {
      allowProposedAspects: false, maxAspects: 5,
    });
    expect(result.mentions[0]).toMatchObject({
      sentiment: 'neutral', reasonType: 'neutral_observation', reasonCategory: 'other_reason',
    });
    expect(result.qualityFlags).not.toContain('reason_sentiment_mismatch');
  });

  it('retains a proposed aspect label and emits an explicit quality flag', async () => {
    const { service } = createService({ mentions: [{
      aspect_code: 'campus_parking', aspect_label: 'Parkir kampus', sentiment: 'negative',
      reason_type: 'dissatisfaction_driver', reason_category: 'other_reason',
      evidence_quotes: ['parkir penuh'],
    }] });
    const result = await service.analyzeComment('parkir penuh', { allowProposedAspects: true, maxAspects: 5 });
    expect(result.mentions[0]).toMatchObject({
      aspectCode: 'other', isProposedAspect: true, proposedAspectLabel: 'Parkir kampus',
    });
    expect(result.qualityFlags).toContain('proposed_aspect_detected');
  });

  it('maps unknown reason categories to other_reason with a quality flag', async () => {
    const { service } = createService({ mentions: [{
      aspect_code: 'service_speed', sentiment: 'negative', reason_type: 'dissatisfaction_driver',
      reason_category: 'made_up_reason', evidence_quotes: ['antrean lama'],
    }] });
    const result = await service.analyzeComment('antrean lama', { allowProposedAspects: false, maxAspects: 5 });
    expect(result.mentions[0].reasonCategory).toBe('other_reason');
    expect(result.qualityFlags).toContain('unknown_reason_category');
  });


  it('strips harmless model metadata but still rejects invalid taxonomy enums', async () => {
    const extraField = createService({ mentions: [{
      aspect_code: 'service_speed', sentiment: 'negative', reason_type: 'dissatisfaction_driver',
      reason_category: 'long_waiting_time', evidence_quotes: ['antrean lama'], confidence: 0.99,
    }] });
    const extraFieldResult = await extraField.service.analyzeComment('antrean lama', {
      allowProposedAspects: false, maxAspects: 5,
    });
    expect(extraFieldResult.mentions).toHaveLength(1);

    const invalidEnum = createService({ mentions: [{
      aspect_code: 'service_speed', sentiment: 'very_negative', reason_type: 'dissatisfaction_driver',
      reason_category: 'long_waiting_time', evidence_quotes: ['antrean lama'],
    }] });
    await expect(invalidEnum.service.analyzeComment('antrean lama', { allowProposedAspects: false, maxAspects: 5 }))
      .rejects.toThrow(/schema/);
  });

  it('normalizes null optional fields and a single evidence quote string', async () => {
    const { service } = createService({ mentions: [{
      aspect_code: 'service_speed',
      sentiment: 'negative',
      sentiment_strength: null,
      reason_type: 'dissatisfaction_driver',
      reason_category: 'long_waiting_time',
      reason_description: null,
      evidence_quotes: 'antrean lama',
    }] });
    const result = await service.analyzeComment('antrean lama', {
      allowProposedAspects: false, maxAspects: 5,
    });
    expect(result.mentions[0].evidence).toHaveLength(1);
    expect(result.mentions[0].evidence[0].status).toBe('valid');
    expect(result.mentions[0].sentimentStrength).toBeUndefined();
  });

  it('retries once when the model returns a schema-invalid completion', async () => {
    const valid = {
      mentions: [{
        aspect_code: 'service_speed',
        sentiment: 'negative',
        reason_type: 'dissatisfaction_driver',
        reason_category: 'long_waiting_time',
        evidence_quotes: ['antrean lama'],
      }],
    };
    const groq = {
      model: 'test-model',
      completeJson: vi.fn()
        .mockResolvedValueOnce({
          content: JSON.stringify({ mentions: [{ ...valid.mentions[0], reason_type: 'negative' }] }),
          modelId: 'test-model',
        })
        .mockResolvedValueOnce({ content: JSON.stringify(valid), modelId: 'test-model' }),
    };
    const service = new StudentFeedbackIntelligenceAnalysisService(groq as never);
    const result = await service.analyzeComment('antrean lama', {
      allowProposedAspects: false, maxAspects: 5,
    });
    expect(groq.completeJson).toHaveBeenCalledTimes(2);
    expect(groq.completeJson.mock.calls[1][0]).toContain('failed application schema validation');
    expect(JSON.parse(groq.completeJson.mock.calls[1][1])).toMatchObject({
      validation_problems: [expect.stringContaining('mentions.0.reason_type')],
    });
    expect(result.mentions[0].reasonType).toBe('dissatisfaction_driver');
  });


  it('rejects an empty completion and malformed JSON explicitly', async () => {
    const empty = createService('');
    await expect(empty.service.analyzeComment('komentar', { allowProposedAspects: false, maxAspects: 5 }))
      .rejects.toThrow(/empty/i);
    const malformed = createService('{invalid json');
    await expect(malformed.service.analyzeComment('komentar', { allowProposedAspects: false, maxAspects: 5 }))
      .rejects.toThrow(/valid JSON/i);
  });

  it('extracts question-aware diagnostic values and preserves not-stated dimensions', async () => {
    const quote = 'Portal akademik tidak dapat dibuka';
    const { service, groq } = createService({
      mentions: [],
      diagnostic_findings: {
        condition: { status: 'stated', value: 'Portal akademik tidak dapat dibuka', evidence_quote: quote },
        frequency: { status: 'not_stated', value: null, evidence_quote: null },
        impact: { status: 'not_stated', value: null, evidence_quote: null },
        reason: { status: 'not_stated', value: null, evidence_quote: null },
        resolution_status: { status: 'not_stated', value: null, evidence_quote: null },
      },
      finding_relationship: {
        type: 'confirmed',
        explanation: 'The response explicitly reports the same portal access issue.',
        evidence_quote: quote,
      },
    });
    const result = await service.analyzeComment(quote + '.', {
      allowProposedAspects: false,
      maxAspects: 5,
      questionText: 'Apa kendala yang masih Anda alami?',
      diagnosticDimension: 'condition',
      initialFinding: {
        findingCode: 'FND-001',
        aspectCode: 'digital_service_usability',
        issueTitle: 'Portal sulit diakses',
        issueSummary: 'Mahasiswa menyebut portal gagal dibuka.',
      },
    });
    expect(groq.completeJson.mock.calls[0][0]).toContain('question_text');
    expect(groq.completeJson.mock.calls[0][1]).toContain('Apa kendala yang masih Anda alami?');
    expect(result.diagnosticFindings?.condition).toMatchObject({
      status: 'stated',
      value: 'Portal akademik tidak dapat dibuka',
      evidenceQuote: quote,
      reviewRequired: false,
    });
    expect(result.diagnosticFindings?.frequency).toMatchObject({ status: 'not_stated', reviewRequired: false });
    expect(result.findingRelationship).toMatchObject({
      type: 'confirmed',
      evidenceQuote: quote,
      reviewRequired: true,
    });
  });

  it('downgrades unsupported relationship classifications to not_confirmed', async () => {
    const { service } = createService({
      mentions: [],
      finding_relationship: {
        type: 'resolved',
        explanation: 'The issue has been fixed.',
        evidence_quote: 'Everything is perfect now.',
      },
    });
    const result = await service.analyzeComment('Petugas sangat ramah.', {
      allowProposedAspects: false,
      maxAspects: 5,
      initialFinding: {
        findingCode: 'FND-002',
        aspectCode: 'service_speed',
        issueTitle: 'Antrean lama',
        issueSummary: 'Waktu tunggu panjang.',
      },
    });
    expect(result.findingRelationship).toMatchObject({
      type: 'not_confirmed',
      evidenceQuote: null,
      reviewRequired: true,
    });
    expect(result.qualityFlags).toContain('invalid_relationship_evidence');
  });

  it.each([
    ['confirmed', 'Portal masih tidak dapat dibuka.'],
    ['expanded', 'Portal masih tidak dapat dibuka dan sekarang transaksi juga gagal.'],
    ['contradicted', 'Portal dapat dibuka kembali dengan normal.'],
    ['resolved', 'Portal sudah diperbaiki dan dapat dibuka kembali.'],
    ['not_confirmed', null],
    ['new', 'Selain portal, antrean loket juga terlalu panjang.'],
  ] as const)('retains the %s relationship proposal and requires staff review', async (type, quote) => {
    const relationText = quote ?? 'Saya tidak memiliki informasi tambahan.';
    const { service } = createService({
      mentions: [],
      finding_relationship: {
        type,
        explanation: 'Proposed relationship based on the follow-up answer.',
        ...(quote ? { evidence_quote: quote } : {}),
      },
      diagnostic_findings: {
        condition: { status: 'not_stated', value: null, evidence_quote: null },
        frequency: { status: 'not_stated', value: null, evidence_quote: null },
        impact: { status: 'not_stated', value: null, evidence_quote: null },
        reason: { status: 'not_stated', value: null, evidence_quote: null },
        resolution_status: { status: 'not_stated', value: null, evidence_quote: null },
      },
    });
    const result = await service.analyzeComment(relationText, {
      allowProposedAspects: false,
      maxAspects: 5,
      questionText: 'Bagaimana kondisi layanan saat ini?',
      initialFinding: {
        findingCode: 'FND-RELATION',
        aspectCode: 'digital_service_usability',
        issueTitle: 'Akses portal',
        issueSummary: 'Mahasiswa melaporkan gangguan akses portal.',
      },
    });
    expect(result.findingRelationship).toMatchObject({
      type,
      reviewRequired: true,
      evidenceQuote: quote,
    });
  });

  it('redacts sensitive details from question and initial-finding context before model submission', async () => {
    const { service, groq } = createService({
      mentions: [],
      diagnostic_findings: {
        condition: { status: 'not_stated', value: null, evidence_quote: null },
        frequency: { status: 'not_stated', value: null, evidence_quote: null },
        impact: { status: 'not_stated', value: null, evidence_quote: null },
        reason: { status: 'not_stated', value: null, evidence_quote: null },
        resolution_status: { status: 'not_stated', value: null, evidence_quote: null },
      },
    });
    await service.analyzeComment('Belum ada informasi tambahan.', {
      allowProposedAspects: false,
      maxAspects: 5,
      questionText: 'Hubungi aliif@example.edu jika perlu bantuan.',
      initialFinding: {
        findingCode: 'FND-PRIVACY',
        aspectCode: 'service_speed',
        issueTitle: 'Masalah untuk aliif@example.edu',
        issueSummary: 'Rincian mahasiswa aliif@example.edu.',
      },
    });
    const userPayload = groq.completeJson.mock.calls[0][1];
    expect(userPayload).not.toContain('aliif@example.edu');
    expect(userPayload).toContain('[REDACTED_EMAIL]');
    expect(userPayload).toContain('FND-PRIVACY');
  });

  it('uses a versioned prompt with aspect-level negation, mixed and neutral instructions', () => {
    const prompt = buildStudentFeedbackIntelligenceExtractionPrompt({ maxAspects: 4, allowProposedAspects: false });
    expect(prompt).toContain('Assign sentiment independently to each aspect');
    expect(prompt).toContain('Treat negation');
    expect(prompt).toContain('Use neutral for factual statements');
    expect(prompt).toContain('Each mention must use these exact property names');
    expect(prompt).toContain('The "reason_type" property must be exactly one of');
    expect(prompt).toContain('The "evidence_quotes" property must always be an array');
    expect(prompt).toContain('Use mixed only when the same aspect');
    expect(prompt).toContain('return no more than 4 mentions');
    expect(STUDENT_FEEDBACK_INTELLIGENCE_PROMPT_FINGERPRINT).toMatch(/^[a-f0-9]{64}$/);
  });

});
