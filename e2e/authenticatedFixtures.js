import { test as base, expect } from './fixtures';
export const AUTH_PREVIEW_ENV = 'PLAYWRIGHT_AUTH_BASE_URL';
function getAuthPreviewURL() {
    var _a;
    const value = (_a = process.env[AUTH_PREVIEW_ENV]) === null || _a === void 0 ? void 0 : _a.trim();
    if (!value)
        return undefined;
    let url;
    try {
        url = new URL(value);
    }
    catch (_b) {
        throw new Error(`${AUTH_PREVIEW_ENV} must be an absolute http(s) URL`);
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new Error(`${AUTH_PREVIEW_ENV} must use http or https`);
    }
    return url.toString();
}
export const test = base.extend({
    authPreviewURL: async ({}, use, testInfo) => {
        const url = getAuthPreviewURL();
        if (!url) {
            testInfo.skip(true, `Set ${AUTH_PREVIEW_ENV} to an authorized start-preview.sh URL`);
            return;
        }
        await use(url);
    },
    authenticatedPage: async ({ page, runtimeErrors, authPreviewURL }, use) => {
        // This dependency installs the shared page/worker error listeners before boot.
        void runtimeErrors;
        await page.goto(authPreviewURL, { waitUntil: 'domcontentloaded' });
        await use(page);
    }
});
export { expect };
