import {describe, expect, it} from 'vitest';
import {auditTranslations} from '../../scripts/check-translations.mjs';

describe('translations completeness', () => {
  it('defines every static i18n key referenced across src/ in local fallback packs', async() => {
    const report = await auditTranslations();
    expect(report.missing).toEqual([]);
    expect(report.missingCount).toBe(0);
  });
});
