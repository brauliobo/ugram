import {expect, test} from '../telegram';
import {defaultSampleThemes, setPrivacyRule, settingsState} from '../../../src/tests/telegramApi/world/settings';

async function openSettings(page) {
  const toolsButton = page.locator('#column-left .sidebar-tools-button');
  await expect(toolsButton).toBeVisible();
  await toolsButton.click();
  const menu = page.locator('.btn-menu.active');
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', {name: /Settings/}).click();
  const settingsTab = page.locator('#column-left .settings-container:visible');
  await expect(settingsTab).toBeVisible();
  await expect(settingsTab.getByTestId('settings-overview')).toBeVisible();
  await expect(page.getByRole('navigation', {name: 'Main navigation'}).getByRole('button', {name: 'Settings'})).toHaveAttribute('aria-current', 'page');
  return settingsTab;
}

async function visitAndReturn(settingsTab, page, rowTestId, childTestId) {
  const row = settingsTab.getByTestId(rowTestId);
  await expect(row).toBeVisible();
  await row.click();
  const childTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
    has: page.getByTestId(childTestId)
  });
  await expect(childTab).toBeVisible();
  await expect(childTab.getByTestId(childTestId)).toBeVisible();
  await childTab.locator('.sidebar-close-button').click();
  await expect(settingsTab.getByTestId('settings-overview')).toBeVisible();
}

test('opens Settings, checks profile summary and every route, shares QR code, and returns to the open chat', async({page, telegram, boot}) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

  const alice = telegram.world.addUser({firstName: 'Alice', lastName: 'Wonder', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});

  const state = settingsState(telegram.world, alice.id);
  state.about = 'Building Ugram';
  state.starsBalance = 42;
  state.starsTransactions = [{
    _: 'starsTransaction',
    pFlags: {},
    id: 'tx-1',
    amount: {_: 'starsAmount', amount: 42, nanos: 0},
    date: telegram.world.now,
    peer: {_: 'starsTransactionPeerPremiumBot'}
  }];
  state.themes = defaultSampleThemes();
  setPrivacyRule(telegram.world, alice.id, 'privacyKeyAddedByPhone', [{_: 'privacyValueAllowContacts'}]);

  await boot([alice]);

  const chat = page.locator('.chatlist-chat', {hasText: 'Bob'});
  await expect(chat).toBeVisible();
  await chat.click();
  await expect(page.locator('.bubble .translatable-message', {hasText: 'Hello Alice'})).toBeVisible();

  const settingsTab = await openSettings(page);

  await expect(settingsTab.getByTestId('settings-profile-name')).toHaveText('Alice Wonder');
  await expect(settingsTab.getByTestId('settings-profile-phone')).toHaveText('15550100001');
  await expect(settingsTab.getByTestId('settings-profile-about')).toHaveText('Building Ugram');
  await expect(settingsTab.getByTestId('settings-row-active-sessions')).toContainText('1');
  await expect(settingsTab.getByTestId('settings-row-stars')).toContainText('42');
  await expect(settingsTab.getByTestId('settings-row-language')).toContainText('English');

  // Search filters Settings rows and clearing restores them.
  const search = settingsTab.getByTestId('settings-search');
  await search.fill('general');
  await expect(settingsTab.getByTestId('settings-row-general')).toBeVisible();
  await expect(settingsTab.getByTestId('settings-row-notifications')).toHaveCount(0);
  await search.fill('');
  await expect(settingsTab.getByTestId('settings-row-notifications')).toBeVisible();

  // Profile more menu opens and shows Logout.
  const more = settingsTab.getByTestId('settings-profile-more');
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(settingsTab.getByTestId('settings-profile-logout')).toBeVisible();
  await more.click();
  await expect(settingsTab.getByTestId('settings-profile-menu')).toHaveCount(0);

  // Visit every Settings sub-page and return.
  const routes = [
    ['settings-row-notifications', 'notifications-settings'],
    ['settings-row-privacy', 'privacy-and-security-settings'],
    ['settings-row-general', 'general-settings'],
    ['settings-row-folders', 'chat-folders-tab'],
    ['settings-row-data', 'data-storage-settings'],
    ['settings-row-active-sessions', 'active-sessions-settings'],
    ['settings-row-power-saving', 'power-saving-root'],
    ['settings-row-language', 'language-settings'],
    ['settings-row-speakers', 'speakers-camera-settings'],
    ['settings-row-stickers', 'stickers-emoji-settings'],
    ['settings-row-quick-reaction', 'quick-reaction-settings'],
    ['settings-row-archive', 'archive-settings'],
    ['settings-row-keyboard', 'keyboard-shortcuts'],
    ['settings-row-downloads', 'downloads-tab'],
    ['settings-row-business', 'telegram-business-tab'],
    ['settings-profile-edit', 'edit-profile-tab']
  ];
  for(const [rowTestId, childTestId] of routes) {
    await visitAndReturn(settingsTab, page, rowTestId, childTestId);
  }

  // Services action popups (Premium, Stars wallet, Send Gift).
  await settingsTab.getByTestId('settings-row-premium').click();
  const actionPopup = page.getByTestId('settings-action-popup');
  await expect(actionPopup.getByRole('dialog', {name: 'Telegram Premium'})).toBeVisible();
  await expect(actionPopup.getByTestId('settings-premium-plan-12')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(actionPopup).toHaveCount(0);

  await settingsTab.getByTestId('settings-row-stars').click();
  await expect(actionPopup.getByTestId('settings-wallet-balance')).toContainText('42');
  await expect(actionPopup.getByTestId('settings-wallet-history')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(actionPopup).toHaveCount(0);

  await settingsTab.getByTestId('settings-row-send-gift').click();
  await expect(actionPopup.getByTestId('settings-gift-recipient-search')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(actionPopup).toHaveCount(0);

  // Share QR code: Escape closes, reopen, export contact token, switch theme & night mode, copy image, Close button closes.
  await settingsTab.getByTestId('settings-profile-qr').click();
  const qrPopup = page.getByTestId('my-qr-popup');
  await expect(qrPopup).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(qrPopup).toBeHidden();

  await settingsTab.getByTestId('settings-profile-qr').click();
  await expect(qrPopup).toBeVisible();
  await expect(qrPopup).toHaveAttribute('role', 'dialog');
  await expect(qrPopup).toHaveAttribute('aria-modal', 'true');
  await expect(qrPopup.getByTestId('my-qr-layout')).toHaveClass(/ready/);
  await expect(qrPopup.getByTestId('my-qr-canvas')).toBeVisible();

  const themes = qrPopup.locator('.my-qr-popup-themes .theme-container');
  await expect(themes).toHaveCount(2);
  await themes.nth(1).click();
  await expect(themes.nth(1)).toHaveClass(/active/);

  const nightToggle = qrPopup.getByTestId('my-qr-night-mode');
  await nightToggle.click();
  await expect(nightToggle).toHaveAttribute('aria-pressed', 'true');

  await qrPopup.getByTestId('my-qr-copy').click();
  await expect(page.locator('.toast')).toContainText(/QR Code copied|Link copied/i);
  // Dismiss the toast overlay before clicking Close on the QR dialog.
  await page.keyboard.press('Escape');
  await expect(page.locator('.toast')).toBeHidden();

  await qrPopup.getByRole('button', {name: 'Close'}).click();
  await expect(qrPopup).toBeHidden();

  // Return from Settings without reloading or losing the open chat.
  await settingsTab.locator('.sidebar-close-button').click();
  await expect(settingsTab).toBeHidden();
  await expect(page.locator('.bubble .translatable-message', {hasText: 'Hello Alice'})).toBeVisible();

  expect(telegram.requestsOf('users.getFullUser').length).toBeGreaterThan(0);
  expect(telegram.requestsOf('account.getAuthorizations').length).toBeGreaterThan(0);
  expect(telegram.requestsOf('account.getPassword').length).toBeGreaterThan(0);
  expect(telegram.requestsOf('payments.getStarsStatus').length).toBeGreaterThan(0);
  expect(telegram.requestsOf('contacts.exportContactToken').length).toBeGreaterThan(0);
  expect(telegram.requestsOf('messages.getDialogFilters').length).toBeGreaterThan(0);
});
