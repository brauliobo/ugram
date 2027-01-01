import {expect} from '../telegram';

export async function openGiftsTab(page, chatTitle) {
  await expect(page.locator('.chat.active .topbar')).toContainText(chatTitle);
  const toggleBtn = page.locator('.chat.active [data-testid="chat-topbar-sidebar-toggle"]');
  if((await toggleBtn.getAttribute('aria-pressed')) !== 'true') {
    await toggleBtn.click();
  }
  const giftsPane = page.locator('#column-right .sidebar-slider-item.tabs-tab.active [data-testid="stargifts-profile-tab"]');
  const activeTab = page.locator('#column-right .sidebar-slider-item.tabs-tab.active .search-super-tabs .menu-horizontal-div-item', {hasText: 'Gifts'});
  await expect(giftsPane.or(activeTab).first()).toBeVisible();
  if(!(await giftsPane.isVisible().catch(() => false))) {
    await activeTab.evaluate((el) => el.click());
  }
  await expect(giftsPane).toBeVisible();
}

export async function closeRightSidebar(page) {
  await page.locator('.chat.active [data-testid="chat-topbar-sidebar-toggle"][aria-pressed="true"]').click();
  await expect(page.locator('body')).not.toHaveClass(/is-right-column-shown/);
}
