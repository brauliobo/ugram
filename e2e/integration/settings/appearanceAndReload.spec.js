import {expect, test} from '../telegram';
import {defaultSampleThemes, defaultSampleWallPapers, settingsState} from '../../../src/tests/telegramApi/world/settings';
import {closeCurrentLeftTab, openSettings, openSettingsSubtab} from './helpers';

const ONE_PIXEL_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41,
  0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d,
  0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82
]);

async function setRangeValue(locator, value) {
  await locator.evaluate((element, nextValue) => {
    element.value = String(nextValue);
    element.dispatchEvent(new Event('input', {bubbles: true}));
  }, value);
}

test('changes theme, text size, wallpaper, power saving, send shortcut and proxy, then keeps them after reload and in another tab', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  alice.premium = true;
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Ping'});

  const state = settingsState(telegram.world, alice.id);
  state.themes = defaultSampleThemes();
  state.wallPapers = defaultSampleWallPapers(telegram.world);

  await boot([alice]);

  const bobRow = page.locator('.chatlist-chat', {hasText: 'Bob'});
  await expect(bobRow).toBeVisible();
  await bobRow.click();
  await expect(page.locator('.bubble .translatable-message', {hasText: 'Ping'})).toBeVisible();

  // Open General Settings.
  const {settingsTab, childTab: generalTab} = await openSettingsSubtab(page, 'settings-row-general', 'general-settings');

  // Switch theme to Night and pick a custom accent.
  await generalTab.getByTestId('general-theme-night').click();
  await expect(page.locator('html')).toHaveClass(/night/);
  const accentCircle = generalTab.locator('[data-testid="general-accent-picker"] [data-testid^="general-accent-"]').nth(1);
  await expect(accentCircle).toBeVisible();
  await accentCircle.click();

  // Cloud theme from account.getThemes.
  const cloudThemes = generalTab.locator('[data-testid="general-theme-picker"] .theme-container');
  await expect(cloudThemes.first()).toBeVisible();
  await cloudThemes.first().click();

  // Name color (account.updateColor).
  await generalTab.getByTestId('general-your-name-color').click();
  await generalTab.locator('[data-testid="general-name-color-picker"] .general-name-color-swatch').nth(2).click();
  await expect.poll(() => telegram.requestsOf('account.updateColor').length).toBeGreaterThan(0);

  // Font family, text size, interface scale, time format.
  await generalTab.locator('.row', {hasText: /Font Family/i}).click();
  await generalTab.getByTestId('general-font-family').click();
  await page.locator('.standard-select-menu .standard-select-option[data-value="inter"]').click();
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ds-font-sans'))).toContain('Inter');

  await setRangeValue(generalTab.getByTestId('general-text-size-input'), 18);
  await expect(generalTab.getByTestId('general-text-size-input')).toHaveValue('18');

  const defaultScaleToggle = generalTab.getByTestId('general-default-interface-scale');
  if(await defaultScaleToggle.isChecked()) {
    await defaultScaleToggle.uncheck();
  }
  await setRangeValue(generalTab.getByTestId('general-interface-scale-slider'), 115);
  await expect.poll(() => page.evaluate(() => document.documentElement.style.fontSize)).toBe('18.4px');

  await generalTab.getByTestId('general-time-h12').click();
  await expect(generalTab.locator('[data-testid="general-time-h12"] input')).toBeChecked();

  // Chat Background: select wallpaper, toggle blur, upload PNG wallpaper, set background color, reset, then re-apply blur wallpaper.
  await generalTab.getByTestId('general-chat-background').click();
  const backgroundTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
    has: page.getByTestId('chat-background-settings')
  });
  await expect(backgroundTab).toBeVisible();
  const wallpaperGrid = backgroundTab.getByTestId('chat-background-grid');
  await expect(wallpaperGrid).toHaveAttribute('aria-busy', 'false');
  const sampleWallpaper = wallpaperGrid.locator('.grid-item[data-id="2001"]');
  await expect(sampleWallpaper).toBeVisible();
  await sampleWallpaper.click();

  const blurToggle = backgroundTab.getByTestId('chat-background-blur');
  await expect(blurToggle).toBeEnabled();
  await blurToggle.locator('..').click();
  await expect(blurToggle).toBeChecked();

  const [fileChooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    backgroundTab.getByTestId('chat-background-upload').click()
  ]);
  await fileChooser.setFiles({
    name: 'custom.png',
    mimeType: 'image/png',
    buffer: ONE_PIXEL_PNG
  });
  await expect.poll(() => telegram.requestsOf('account.uploadWallPaper').length).toBe(1);

  await backgroundTab.getByTestId('chat-background-color').click();
  const colorTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
    has: page.getByTestId('background-color-settings')
  });
  await expect(colorTab).toBeVisible();
  const swatch = colorTab.locator('[data-testid="background-color-grid"] .grid-item').first();
  await swatch.click();
  await expect(swatch).toHaveClass(/active/);
  await closeCurrentLeftTab(page);
  await expect(backgroundTab.getByTestId('chat-background-settings')).toBeVisible();

  await backgroundTab.getByTestId('chat-background-reset').click();
  await sampleWallpaper.click();
  await expect(blurToggle).toBeEnabled();
  await blurToggle.locator('..').click();
  await expect(blurToggle).toBeChecked();
  await closeCurrentLeftTab(page);
  await expect(generalTab.getByTestId('general-settings')).toBeVisible();

  // Power Saving Mode: nested toggle + master toggle.
  await generalTab.getByTestId('general-power-saving').click();
  const powerTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
    has: page.getByTestId('power-saving-root')
  });
  await expect(powerTab).toBeVisible();
  const allPowerToggle = powerTab.getByTestId('power-saving-all');
  if(await allPowerToggle.isChecked()) {
    await allPowerToggle.locator('..').click();
  }
  await powerTab.getByTestId('power-saving-row-stickers').click({position: {x: 40, y: 20}});
  const stickersChat = powerTab.getByTestId('power-saving-stickers_chat');
  await expect(stickersChat).toBeEnabled();
  const initialStickersChat = await stickersChat.isChecked();
  await stickersChat.locator('..').click();
  const changedStickersChat = !initialStickersChat;
  await allPowerToggle.locator('..').click();
  await expect(allPowerToggle).toBeChecked();
  await expect(stickersChat).toBeDisabled();
  await closeCurrentLeftTab(page);
  await closeCurrentLeftTab(page);
  await expect(settingsTab.getByTestId('settings-overview')).toBeVisible();

  // Keyboard Shortcuts: change Send shortcut to Ctrl+Enter.
  await settingsTab.getByTestId('settings-row-keyboard').click();
  const keyboardTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
    has: page.getByTestId('keyboard-shortcuts')
  });
  await expect(keyboardTab).toBeVisible();
  await expect(keyboardTab.getByTestId('keyboard-shortcuts-section-formatting')).toContainText('Formatting');
  const sendSelect = keyboardTab.getByTestId('keyboard-shortcut-send-select');
  await sendSelect.click();
  await page.locator('.standard-select-menu .standard-select-option[data-value="ctrlEnter"]').click();
  await expect(sendSelect).toHaveAttribute('data-value', 'ctrlEnter');
  await expect(keyboardTab.getByTestId('keyboard-shortcut-row-new-line').locator('.shortcut-kbd')).toHaveCount(1);
  await closeCurrentLeftTab(page);

  // Proxy Settings from Data and Storage (web runtime shows desktop-required banner).
  await settingsTab.getByTestId('settings-row-data').click();
  const dataTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
    has: page.getByTestId('data-storage-settings')
  });
  await expect(dataTab).toBeVisible();
  await dataTab.getByTestId('data-storage-proxy-settings').click();
  const proxyTab = page.locator('#column-left .sidebar-slider-item:visible').filter({
    has: page.getByTestId('proxy-settings-tab')
  });
  await expect(proxyTab.getByTestId('proxy-web-notice')).toBeVisible();
  await expect(proxyTab.getByTestId('proxy-use-toggle')).toBeDisabled();
  await closeCurrentLeftTab(page);
  await closeCurrentLeftTab(page);

  // Close Settings back to Bob's chat and verify Ctrl+Enter send shortcut in composer.
  await closeCurrentLeftTab(page);
  const composer = page.locator('.input-message-input').first();
  await expect(composer).toBeVisible();
  await composer.click();
  await composer.fill('Draft with Enter');
  await page.keyboard.press('Enter');
  expect(telegram.requestsOf('messages.sendMessage')).toHaveLength(0);
  await page.keyboard.press('Control+Enter');
  await expect.poll(() => telegram.requestsOf('messages.sendMessage').length).toBe(1);

  // Reload and verify persisted appearance, power saving and shortcut settings.
  await page.reload({waitUntil: 'domcontentloaded'});
  await expect(page.locator('#ugram-cold-shell')).toHaveCount(0);
  await expect(page.locator('#column-left .sidebar-tools-button')).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/night/);
  await expect.poll(() => page.evaluate(() => document.documentElement.style.fontSize)).toBe('18.4px');
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ds-font-sans'))).toContain('Inter');

  const {childTab: reloadedGeneral} = await openSettingsSubtab(page, 'settings-row-general', 'general-settings');
  await expect(reloadedGeneral.getByTestId('general-text-size-input')).toHaveValue('18');
  await expect(reloadedGeneral.locator('[data-testid="general-time-h12"] input')).toBeChecked();
  await reloadedGeneral.getByTestId('general-power-saving').click();
  const reloadedPower = page.locator('#column-left .sidebar-slider-item:visible').filter({
    has: page.getByTestId('power-saving-root')
  });
  await expect(reloadedPower.getByTestId('power-saving-all')).toBeChecked();
  await expect(reloadedPower.getByTestId('power-saving-stickers_chat')).toBeChecked({checked: changedStickersChat});
  await closeCurrentLeftTab(page);
  await closeCurrentLeftTab(page);

  const settingsAfterReload = page.locator('#column-left .settings-container:visible');
  await settingsAfterReload.getByTestId('settings-row-keyboard').click();
  const reloadedKeyboard = page.locator('#column-left .sidebar-slider-item:visible').filter({
    has: page.getByTestId('keyboard-shortcuts')
  });
  await expect(reloadedKeyboard.getByTestId('keyboard-shortcut-send-select')).toHaveAttribute('data-value', 'ctrlEnter');

  // Second tab in the same browser context sees the saved appearance settings too.
  const page2 = await page.context().newPage();
  await page2.goto(page.url(), {waitUntil: 'domcontentloaded'});
  await expect(page2.locator('#ugram-cold-shell')).toHaveCount(0);
  await expect(page2.locator('#column-left .sidebar-tools-button')).toBeVisible();
  await expect(page2.locator('html')).toHaveClass(/night/);
  await expect.poll(() => page2.evaluate(() => document.documentElement.style.fontSize)).toBe('18.4px');
  await page2.close();
});
