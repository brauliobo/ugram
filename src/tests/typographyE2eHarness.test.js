import {mountTypographyE2E} from '@components/typographyE2eHarness';

describe('typography browser harness', () => {
  afterEach(() => window.__typographyE2E?.destroy());

  it('mounts multilingual production-class surfaces and controls their scale', () => {
    const harness = mountTypographyE2E();
    expect(document.querySelector('[data-testid="typography-message"]')?.textContent).toContain('العربية');
    expect(document.querySelector('[data-testid="typography-settings-caption"]')?.textContent).toContain('日本語');
    harness.setMessageSize(20);
    expect(document.querySelector('[data-testid="typography-e2e"]')?.style.getPropertyValue('--messages-text-size')).toBe('20px');
    harness.setTextScale(2);
    expect(document.documentElement.style.fontSize).toBe('32px');
  });
});
