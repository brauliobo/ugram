import {expect, test} from './fixtures';

async function mountSharedFolder(page, options = {}) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async({modulePath, options}) => {
    const {mountSharedFolderE2E} = await import(modulePath);
    mountSharedFolderE2E(options);
  }, {modulePath: '/src/vue/settings/sharedFolderE2eHarness.js', options});
}

test('activates the complete native shared-folder production surface', async({page, runtimeErrors}) => {
  await mountSharedFolder(page);
  const tab = page.getByTestId('shared-folder-tab');
  await expect(tab).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('shared-folder-title')).toContainText('E2E shared folder');
  await expect(page.getByTestId('shared-folder-description')).toContainText('E2E shared folder');
  await expect(page.getByTestId('shared-peer--202')).toContainText('Eligible Group');
  await expect(page.getByTestId('shared-peer--202')).toContainText('12 members');
  await expect(page.getByTestId('shared-peer--303')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('shared-peer--808')).toHaveCount(0);

  await page.getByTestId('shared-peer--202').click();
  await expect(page.getByTestId('shared-peer--202')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('shared-peer--303').click({force: true});
  await page.getByTestId('shared-peer--505').click({force: true});
  await page.getByTestId('shared-peer-606').click({force: true});
  await page.getByTestId('shared-peer-707').click({force: true});
  await expect.poll(() => page.evaluate(() => window.__sharedFolderVueE2E.notifications)).toEqual([
    'SharedFolder.Toast.NoAdminGroup',
    'SharedFolder.Toast.NoAdminChannel',
    'SharedFolder.Toast.NoPrivate',
    'SharedFolder.Toast.NoPrivate'
  ]);

  await page.getByTestId('shared-peer--404').click();
  await expect(page.getByTestId('shared-peer--404')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('shared-peer--202').click();
  await expect(page.getByTestId('shared-peer--202')).toHaveAttribute('aria-checked', 'false');
  await page.getByTestId('shared-peer--202').press('Space');
  await expect(page.getByTestId('shared-peer--202')).toHaveAttribute('aria-checked', 'true');
  await expect(tab).toHaveAttribute('data-dirty', 'true');
  await expect.poll(() => page.evaluate(() => window.__sharedFolderVueE2E.confirmClose())).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__sharedFolderVueE2E.confirmCalls)).toBe(1);

  await page.getByTestId('shared-folder-copy-link').click();
  await expect.poll(() => page.evaluate(() => window.__sharedFolderVueE2E.copied)).toEqual(['https://t.me/+e2e']);

  await page.evaluate(() => window.__sharedFolderVueE2E.failNextSave = true);
  await page.getByTestId('shared-folder-confirm').click();
  await expect(page.getByTestId('shared-folder-action-error')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__sharedFolderVueE2E.saveCalls)).toBe(1);
  await page.getByTestId('shared-folder-confirm').click();
  await expect.poll(() => page.evaluate(() => {
    const state = window.__sharedFolderVueE2E;
    return {closed: state.closed, edited: state.edited, saved: state.saved};
  })).toEqual({closed: 1, edited: 1, saved: [-404, -202]});

  await page.evaluate(() => window.__sharedFolderVueE2E.updateFilter());
  await expect(page.getByTestId('shared-folder-title')).toContainText('Updated folder');
  await expect(page.getByTestId('shared-peer--909')).toBeVisible();
  await expect(page.getByTestId('shared-peer--303')).toHaveCount(0);
  await expect(page.getByTestId('shared-peer--404')).toBeVisible();

  await page.evaluate(() => window.__sharedFolderVueE2E.failNextDelete = true);
  await page.getByTestId('shared-folder-delete-link').click();
  await expect(page.getByTestId('shared-folder-action-error')).toBeVisible();
  await page.getByTestId('shared-folder-delete-link').click();
  await expect.poll(() => page.evaluate(() => {
    const state = window.__sharedFolderVueE2E;
    return {closed: state.closed, deleted: state.deleted, deleteEvents: state.deleteEvents};
  })).toEqual({closed: 2, deleted: 1, deleteEvents: 1});
  await expect.poll(() => page.evaluate(() => window.__sharedFolderVueE2E.reportedErrors)).toEqual([
    {context: 'shared folder edit error', message: 'deterministic save failure'},
    {context: 'shared folder delete error', message: 'deterministic delete failure'}
  ]);

  await page.evaluate(() => window.__sharedFolderVueE2E.destroy());
  await expect(page.locator('.shared-folder-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});

test('renders the no-invite validation state without mutable controls', async({page, runtimeErrors}) => {
  await mountSharedFolder(page, {noInvite: true});
  await expect(page.getByTestId('shared-folder-tab')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('shared-folder-description')).toContainText('There are no chats');
  await expect(page.getByTestId('shared-folder-chats-title')).toContainText('cannot be shared');
  await expect(page.getByTestId('shared-folder-confirm')).toHaveCount(0);
  await expect(page.getByTestId('shared-folder-invite-link')).toHaveCount(0);
  await expect(page.getByTestId('shared-peer--202')).toHaveAttribute('aria-disabled', 'true');
  await page.getByTestId('shared-peer--202').click({force: true});
  await expect(page.getByTestId('shared-peer--202')).toHaveAttribute('aria-checked', 'false');
  await page.evaluate(() => window.__sharedFolderVueE2E.destroy());
  expect(runtimeErrors).toEqual([]);
});

test('recovers from a deterministic peer loading failure', async({page, runtimeErrors}) => {
  await mountSharedFolder(page, {failInitialLoad: true});
  await expect(page.getByTestId('shared-folder-load-error')).toBeVisible();
  await page.getByTestId('shared-folder-retry').click();
  await expect(page.getByTestId('shared-peer--202')).toBeVisible();
  await expect(page.getByTestId('shared-folder-load-error')).toHaveCount(0);
  await page.evaluate(() => window.__sharedFolderVueE2E.destroy());
  expect(runtimeErrors).toEqual([]);
});

for(const viewport of [
  {name: 'phone', width: 390, height: 844},
  {name: 'tablet', width: 820, height: 1180}
]) {
  test(`keeps the shared-folder selector usable on ${viewport.name}`, async({page, runtimeErrors}) => {
    await page.setViewportSize({width: viewport.width, height: viewport.height});
    await mountSharedFolder(page);
    await expect(page.getByTestId('shared-peer--202')).toBeVisible();
    await expect(page.getByTestId('shared-folder-copy-link')).toBeVisible();
    expect(await page.getByTestId('shared-folder-tab').evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.getByTestId('shared-peer--404').click();
    await expect(page.getByTestId('shared-folder-confirm')).toBeVisible();
    await page.evaluate(() => window.__sharedFolderVueE2E.destroy());
    expect(runtimeErrors).toEqual([]);
  });
}
