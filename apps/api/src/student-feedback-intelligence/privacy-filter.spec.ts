import { describe, expect, it } from 'vitest';
import { containsRedactedSensitiveText, redactSensitiveText } from './privacy-filter.js';

describe('Student 2 privacy filtering', () => {
  it('redacts email addresses while preserving length and surrounding context', () => {
    const source = 'Email saya aliif@example.edu untuk bantuan';
    const safe = redactSensitiveText(source);
    expect(safe).not.toContain('aliif@example.edu');
    expect(safe.length).toBe(source.length);
    expect(safe).toContain('untuk bantuan');
  });

  it.each(['NIM: 12345678 antrean lama', 'NPM-202612345678 kampus', 'NIK: 1234567890123456 layanan'])(
    'redacts labelled student and national identifiers: %s',
    (source) => {
      const safe = redactSensitiveText(source);
      expect(safe).not.toContain(source.match(/[0-9]{5,}/)?.[0]);
      expect(safe.length).toBe(source.length);
    },
  );

  it('redacts Indonesian mobile numbers with separators', () => {
    for (const source of ['Hubungi 0812-3456-7890 sekarang', 'Kontak +62 812 3456 7890']) {
      const safe = redactSensitiveText(source);
      expect(safe).not.toMatch(/(?:\+?62|0)8[\d\s().-]{7,}/);
      expect(safe.length).toBe(source.length);
    }
  });

  it('redacts explicitly labelled personal names', () => {
    const source = 'Nama: Ahmad Aliif mengajukan keluhan';
    const safe = redactSensitiveText(source);
    expect(safe).not.toContain('Ahmad Aliif');
    expect(safe.length).toBe(source.length);
    expect(safe).toContain('mengajukan keluhan');
  });

  it('redacts URLs while preserving character offsets', () => {
    const source = 'Lihat https://portal.example.edu/reset?token=abc123 untuk bantuan';
    const safe = redactSensitiveText(source);
    expect(safe).not.toContain('portal.example.edu');
    expect(safe.length).toBe(source.length);
    expect(safe).toContain('untuk bantuan');
  });

  it('leaves non-sensitive service text unchanged', () => {
    const source = 'Antrean di loket akademik berlangsung lama.';
    expect(redactSensitiveText(source)).toBe(source);
    expect(containsRedactedSensitiveText(source)).toBe(false);
  });

  it('reports whether a redaction occurred', () => {
    expect(containsRedactedSensitiveText('Kirim ke a@example.edu')).toBe(true);
  });
});
