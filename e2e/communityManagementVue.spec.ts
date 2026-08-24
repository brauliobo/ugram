import {expect, test} from './fixtures';
import type {Page} from '@playwright/test';

async function mount(page: Page, kind: string) {
  await page.evaluate(async({modulePath, nextKind}: {modulePath: string, nextKind: string}) => {
    const {mountCommunityManagementE2E} = await import(modulePath);
    mountCommunityManagementE2E(nextKind);
  }, {
    modulePath: '/src/vue/settings/communityManagementE2eHarness.ts',
    nextKind: kind
  });
}

test('migrates community creation without an authenticated account', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await mount(page, 'create');
  await expect(page.getByTestId('community-create-tab')).toBeVisible();
  await page.getByTestId('community-create-name').fill('E2E Community');
  await page.getByTestId('community-create-mode-admins').locator('..').click();
  await page.getByTestId('community-create-submit').click();
  await expect.poll(() => page.evaluate(() => {
    const state = (window as any).__communityManagementVueE2E;
    return {createCalls: state.createCalls, opened: state.opened};
  })).toEqual({createCalls: 1, opened: ['edit']});
  await page.evaluate(() => (window as any).__communityManagementVueE2E.destroy());
  expect(runtimeErrors).toEqual([]);
});

test('migrates community editing without an authenticated account', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await mount(page, 'edit');
  await expect(page.getByTestId('community-edit-tab')).toHaveAttribute('data-ready', 'true');
  await page.getByTestId('community-edit-name').fill('E2E Renamed');
  await expect(page.getByTestId('community-edit-save')).toBeEnabled();
  await page.getByTestId('community-edit-save').click();
  await expect.poll(() => page.evaluate(() => {
    const state = (window as any).__communityManagementVueE2E;
    return {title: state.editTitleCalls, closed: state.closed};
  })).toEqual({
    title: [{chatId: 100, title: 'E2E Renamed'}],
    closed: 1
  });
  await page.evaluate(() => (window as any).__communityManagementVueE2E.destroy());
  expect(runtimeErrors).toEqual([]);
});

test('migrates community add and visibility navigation without secrets', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await mount(page, 'add-group');
  await expect(page.getByTestId('community-add-group-tab')).toHaveAttribute('data-ready', 'true');
  await page.getByTestId('community-add-group-create').click();
  await expect.poll(() => page.evaluate(() => (window as any).__communityManagementVueE2E.opened)).toEqual(['create']);
  await expect(page.getByTestId('community-option-100')).toBeVisible();
  await page.getByTestId('community-option-100').click();
  await expect.poll(() => page.evaluate(() => (window as any).__communityManagementVueE2E.opened)).toEqual(['create', 'settings']);
  await page.evaluate(() => (window as any).__communityManagementVueE2E.destroy());

  await mount(page, 'settings');
  await page.getByTestId('community-chat-settings-hidden').evaluate((element) => {
    const input = element as HTMLInputElement;
    input.checked = true;
    input.dispatchEvent(new Event('change', {bubbles: true}));
  });
  await expect(page.getByTestId('community-chat-settings-hidden')).toBeChecked();
  await page.getByTestId('community-chat-settings-save').click();
  await expect.poll(() => page.evaluate(() => {
    const state = (window as any).__communityManagementVueE2E;
    return {visibility: state.visibilityCalls, closed: state.closed};
  })).toEqual({
    visibility: [{communityId: 100, peerId: -200, action: 'hidden'}],
    closed: 1
  });
  await page.evaluate(() => (window as any).__communityManagementVueE2E.destroy());
  expect(runtimeErrors).toEqual([]);
});

test('migrates adding a chat to a community without secrets', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await mount(page, 'add-chat');
  await expect(page.getByTestId('community-candidate--203')).toBeVisible();
  await page.getByTestId('community-candidate--203').click();
  await expect.poll(() => page.evaluate(() => (window as any).__communityManagementVueE2E.opened)).toEqual(['settings']);
  await page.getByTestId('community-add-chat-new-group').click();
  await expect.poll(() => page.evaluate(() => (window as any).__communityManagementVueE2E.opened)).toEqual(['settings', 'new-group', 'settings']);
  await page.evaluate(() => (window as any).__communityManagementVueE2E.destroy());
  expect(runtimeErrors).toEqual([]);
});

test('migrates pending-request row and bulk actions without secrets', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await mount(page, 'pending');
  await expect(page.getByTestId('community-pending-requests-tab')).toHaveAttribute('data-ready', 'true');
  await page.getByTestId('community-pending-add').click();
  await expect.poll(() => page.evaluate(() => (window as any).__communityManagementVueE2E.singleRequestCalls)).toEqual([
    {communityId: 100, peerId: -202, reject: false}
  ]);
  await page.getByTestId('community-pending-add-all').click();
  await expect.poll(() => page.evaluate(() => (window as any).__communityManagementVueE2E.bulkRequestCalls)).toEqual([
    {reject: false}
  ]);
  await page.evaluate(() => (window as any).__communityManagementVueE2E.destroy());
  expect(runtimeErrors).toEqual([]);
});
