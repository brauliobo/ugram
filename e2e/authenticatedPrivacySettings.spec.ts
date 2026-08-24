import {expect, test} from './authenticatedFixtures';
import type {Locator, Page} from '@playwright/test';

async function openSettings(page: Page) {
  const toolsButton = page.locator('#column-left .sidebar-tools-button');
  await expect(toolsButton).toBeVisible();
  await toolsButton.click();

  const menu = page.locator('.btn-menu.active');
  await expect(menu).toBeVisible();
  await menu.locator('.btn-menu-item.settings').click();

  const settingsTab = page.locator('#column-left .settings-container:visible');
  await expect(settingsTab).toBeVisible();
  await expect(settingsTab.getByTestId('settings-overview')).toBeVisible();
  return settingsTab;
}

async function openPrivacy(page: Page) {
  const settingsTab = await openSettings(page);
  await settingsTab.getByTestId('settings-row-privacy').click();

  const privacyTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
    has: page.locator('.privacy-navigation-container')
  });
  await expect(privacyTab).toBeVisible();
  await expect(privacyTab.locator('.privacy-navigation-container')).toBeVisible();
  return privacyTab;
}

async function openCalls(page: Page, privacyTab: Locator) {
  await privacyTab.getByTestId('privacy-row-calls').click();

  const callsTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
    has: page.getByTestId('privacy-tab-calls')
  });
  await expect(callsTab).toBeVisible();
  await expect(callsTab.getByTestId('privacy-tab-calls')).toHaveAttribute('data-ready', 'true');
  return callsTab;
}

async function closeCurrentTab(page: Page) {
  await page.locator('#column-left .sidebar-slider-item:visible .sidebar-close-button').click();
}

test('changes a migrated privacy leaf and reopens it without runtime errors', async({authenticatedPage: page, runtimeErrors}) => {
  await expect(page.locator('#page-chats')).toBeVisible();

  let privacyTab = await openPrivacy(page);
  let callsTab = await openCalls(page, privacyTab);
  const phoneCallRadio = callsTab.locator('input[name="privacy-calls-phone-call"]:checked');
  const originalValue = await phoneCallRadio.inputValue();
  const nextValue = originalValue === '2' ? '1' : '2';

  await callsTab.getByTestId(`privacy-option-phone-call-${nextValue}`).click();
  await expect(callsTab.locator(`input[name="privacy-calls-phone-call"][value="${nextValue}"]`)).toBeChecked();
  await closeCurrentTab(page);
  await expect(privacyTab).toBeVisible();

  privacyTab = await openPrivacy(page);
  callsTab = await openCalls(page, privacyTab);
  await expect(callsTab.locator(`input[name="privacy-calls-phone-call"][value="${nextValue}"]`)).toBeChecked();

  await callsTab.getByTestId(`privacy-option-phone-call-${originalValue}`).click();
  await expect(callsTab.locator(`input[name="privacy-calls-phone-call"][value="${originalValue}"]`)).toBeChecked();
  await closeCurrentTab(page);

  expect(runtimeErrors).toEqual([]);
});
