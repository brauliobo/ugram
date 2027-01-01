import {expect, test} from './telegram';

test.use({
  permissions: ['camera', 'microphone'],
  launchOptions: {
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']
  }
});

async function openSpeakersAndCamera(page) {
  await page.locator('[data-navigation-id="settings"]').click();
  await page.getByTestId('settings-row-speakers').click();
  const settings = page.getByTestId('speakers-camera-settings');
  await expect(settings).toBeVisible();
  return settings;
}

test('remembers available devices, handles new device IDs on reload and fits narrow and RTL layouts', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const group = world.addSupergroup({title: 'Layout Call', creator: alice, members: [bob]});
  world.send(bob.id, group.peer, {text: 'Join voice'});
  world.languages = [
    {
      _: 'langPackLanguage',
      pFlags: {rtl: true},
      name: 'Arabic',
      native_name: 'العربية',
      lang_code: 'ar',
      plural_code: 'ar',
      strings_count: 100,
      translated_count: 90,
      translations_url: 'https://example.com/ar'
    }
  ];

  await boot([alice]);

  let settings = await openSpeakersAndCamera(page);
  await expect(settings.getByTestId('speakers-camera-meter')).toBeVisible();
  await expect.poll(() => settings.getByTestId('speakers-camera-preview').locator('video').evaluate((video) => Boolean(video.srcObject))).toBe(true);

  const selected = {};
  for(const testId of ['speakers-camera-output', 'speakers-camera-microphone', 'speakers-camera-camera']) {
    await settings.getByTestId(testId).click();
    const picker = page.getByTestId('speakers-camera-picker');
    await expect(picker).toBeVisible();
    const options = picker.locator('input[type="radio"]');
    const count = await options.count();
    expect(count).toBeGreaterThan(1);
    const option = options.nth(1);
    selected[testId] = await option.getAttribute('value');
    await option.locator('..').click();
    await expect(picker).toHaveCount(0);
  }

  await settings.getByTestId('speakers-camera-accept-section').locator('label.row').click();
  await telegram.request('account.changeAuthorizationSettings', (params) => params.call_requests_disabled);
  await expect(settings.getByTestId('speakers-camera-accept-calls')).not.toBeChecked();
  await page.locator('#column-left .sidebar-slider-item:last-child .sidebar-close-button').click();
  await expect(settings).toHaveCount(0);
  await page.getByTestId('settings-row-speakers').click();
  await expect(settings).toBeVisible();
  for(const testId of Object.keys(selected)) {
    await settings.getByTestId(testId).click();
    const picker = page.getByTestId('speakers-camera-picker');
    await expect(picker).toBeVisible();
    await expect(picker.getByTestId(`speakers-camera-picker-device-${selected[testId]}`).locator('input')).toBeChecked();
    await picker.getByTestId('speakers-camera-picker-close').click();
    await expect(picker).toHaveCount(0);
  }

  await page.locator('#column-left .sidebar-slider-item:last-child .sidebar-close-button').click();
  await page.getByTestId('settings-row-language').click();
  const arabic = page.getByTestId('language-option-ar');
  await arabic.click();
  await telegram.request('langpack.getLangPack', (params) => params.lang_code === 'ar');
  await expect(arabic.locator('input')).toBeChecked();
  await expect(arabic.locator('input')).toBeEnabled();
  await page.reload();
  await expect(page.locator('#ugram-cold-shell')).toHaveCount(0);
  await expect(page.locator('#chatlist-container .chatlist-chat', {hasText: 'Layout Call'})).toBeVisible();
  settings = await openSpeakersAndCamera(page);
  await expect(settings.getByTestId('speakers-camera-accept-calls')).not.toBeChecked();
  await settings.getByTestId('speakers-camera-output').click();
  await expect(settings).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId('speakers-camera-picker-overlay')).toHaveAttribute('dir', 'rtl');
  const reloadedPicker = page.getByTestId('speakers-camera-picker');
  await expect(reloadedPicker.getByRole('radio', {name: 'Fake Audio Output 1'})).toBeVisible();
  await expect(reloadedPicker.getByTestId(`speakers-camera-picker-device-${selected['speakers-camera-output']}`)).toHaveCount(0);
  await expect(reloadedPicker.getByRole('radio', {name: 'Default'})).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(reloadedPicker).toHaveCount(0);
  await expect(settings.getByTestId('speakers-camera-output')).toBeFocused();

  await settings.getByTestId('speakers-camera-microphone').click();
  const picker = page.getByTestId('speakers-camera-picker');
  await expect(picker).toBeVisible();
  for(const viewport of [{width: 390, height: 844}, {width: 820, height: 1180}]) {
    await page.setViewportSize(viewport);
    for(const element of [settings, picker]) {
      const bounds = await element.boundingBox();
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.width).toBeLessThanOrEqual(viewport.width);
    }
    if(viewport.width === 390) {
      await expect.poll(() => picker.evaluate((el) => el.getBoundingClientRect().bottom)).toBeCloseTo(viewport.height, 0);
    }
  }
  await page.keyboard.press('Escape');
  await expect(picker).toHaveCount(0);
});
