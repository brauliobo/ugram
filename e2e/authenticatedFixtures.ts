import {test as base, expect} from './fixtures';
import type {Page} from '@playwright/test';

export const AUTH_PREVIEW_ENV = 'PLAYWRIGHT_AUTH_BASE_URL';

function getAuthPreviewURL() {
  const value = process.env[AUTH_PREVIEW_ENV]?.trim();
  if(!value) return undefined;

  let url: URL;
  try {
    url = new URL(value);
  } catch{
    throw new Error(`${AUTH_PREVIEW_ENV} must be an absolute http(s) URL`);
  }

  if(url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${AUTH_PREVIEW_ENV} must use http or https`);
  }

  return url.toString();
}

type AuthenticatedFixtures = {
  authPreviewURL: string,
  authenticatedPage: Page
};

export const test = base.extend<AuthenticatedFixtures>({
  authPreviewURL: async({}, use, testInfo) => {
    const url = getAuthPreviewURL();
    if(!url) {
      testInfo.skip(true, `Set ${AUTH_PREVIEW_ENV} to an authorized start-preview.sh URL`);
      return;
    }

    await use(url);
  },
  authenticatedPage: async({page, runtimeErrors, authPreviewURL}, use) => {
    // This dependency installs the shared page/worker error listeners before boot.
    void runtimeErrors;
    await page.goto(authPreviewURL, {waitUntil: 'domcontentloaded'});
    await use(page);
  }
});

export {expect};
