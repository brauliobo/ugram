import {describe, expect, it} from 'vitest';
import {auditDesignTokens} from '../../scripts/check-design-tokens.mjs';

describe('design-system token completeness', () => {
  it('enforces zero un-tokenized px/rem/em literals across all CSS, SCSS, and Vue styles', () => {
    const report = auditDesignTokens({
      scopeDirs: ['src/vue', 'src/components', 'src/ugram/scss', 'src/scss/partials']
    });
    expect(report.perFile).toEqual([]);
    expect(report.totalViolations).toBe(0);
  });
});
