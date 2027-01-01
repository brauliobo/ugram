import {expect} from '../telegram';

export async function enablePasscode(page) {
  await page.locator('.sidebar-tools-button').click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Settings'}).click();
  await page.locator('[data-testid="settings-row-privacy"]').click();
  await page.locator('[data-testid="privacy-row-passcode"]:not([aria-disabled="true"])').click();
  await expect(page.locator('.privacy-and-security-container')).not.toHaveClass(/\bactive\b/);
  await page.locator('[data-testid="passcode-lock-turn-on"]').click();
  const enterStep = page.locator('[data-testid="passcode-enter-password"]', {hasText: 'Next'});
  await enterStep.locator('[data-testid="passcode-enter-input"]').fill('1234');
  await enterStep.locator('[data-testid="passcode-enter-submit"]').click();
  const confirmStep = page.locator('[data-testid="passcode-enter-password"]', {hasText: 'Set passcode'});
  await confirmStep.locator('[data-testid="passcode-enter-input"]').fill('1234');
  await confirmStep.locator('[data-testid="passcode-enter-submit"]').click();
  await expect(page.locator('[data-testid="passcode-lock-enabled"]')).toBeVisible();
}
