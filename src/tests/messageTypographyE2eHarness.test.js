import { mountMessageTypographyE2E } from '@components/chat/messageTypographyE2eHarness';
describe('forwarded message typography harness', () => {
    afterEach(() => {
        var _a;
        (_a = document.querySelector('[data-testid="message-typography-e2e"]')) === null || _a === void 0 ? void 0 : _a.remove();
        delete window.__messageTypographyE2E;
    });
    it('mounts the long-content forwarded cases used by the browser regression test', () => {
        var _a, _b, _c;
        const root = mountMessageTypographyE2E();
        expect(root.querySelector('[data-testid="forwarded-message-bubble"]')).toBeTruthy();
        expect((_a = root.querySelector('.forwarded-header')) === null || _a === void 0 ? void 0 : _a.textContent).toBe('Forwarded from ExtremelyLongBotIdentityWithoutNaturalBreakpointsAndWithAdditionalContext');
        expect(root.querySelector('.bubble-name-forwarded')).toBeTruthy();
        expect((_b = root.querySelector('[data-testid="forwarded-message-text"]')) === null || _b === void 0 ? void 0 : _b.textContent).toContain('nested media');
        expect((_c = root.querySelector('[data-testid="forwarded-document-name"]')) === null || _c === void 0 ? void 0 : _c.textContent).toContain('.pdf');
        expect(window.__messageTypographyE2E.metrics).toHaveProperty('bubbleWidth');
        expect(window.__messageTypographyE2E.metrics).toHaveProperty('forwardedFontSize');
    });
});
