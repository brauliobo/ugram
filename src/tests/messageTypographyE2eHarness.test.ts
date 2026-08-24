import {mountMessageTypographyE2E} from '@components/chat/messageTypographyE2eHarness';

describe('forwarded message typography harness', () => {
  afterEach(() => {
    document.querySelector('[data-testid="message-typography-e2e"]')?.remove();
    delete (window as any).__messageTypographyE2E;
  });

  it('mounts the long-content forwarded cases used by the browser regression test', () => {
    const root = mountMessageTypographyE2E();

    expect(root.querySelector('[data-testid="forwarded-message-bubble"]')).toBeTruthy();
    expect(root.querySelector('.forwarded-header')?.textContent).toBe('Forwarded from Braulio');
    expect(root.querySelector('.bubble-name-forwarded')).toBeTruthy();
    expect(root.querySelector('[data-testid="forwarded-message-text"]')?.textContent).toContain('nested media');
    expect(root.querySelector('[data-testid="forwarded-document-name"]')?.textContent).toContain('.pdf');
    expect((window as any).__messageTypographyE2E.metrics).toHaveProperty('bubbleWidth');
    expect((window as any).__messageTypographyE2E.metrics).toHaveProperty('forwardedFontSize');
  });
});
