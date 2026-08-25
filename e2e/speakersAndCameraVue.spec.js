import {expect, test} from './fixtures';

async function mount(page, options = {}) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async({modulePath, options}) => {
    const {mountSpeakersAndCameraE2E} = await import(modulePath);
    mountSpeakersAndCameraE2E(options);
  }, {modulePath: '/src/vue/settings/speakersAndCameraE2eHarness.js', options});
  await expect(page.getByTestId('speakers-camera-settings')).toBeVisible();
}

test('selects and tests every device with native Vue dialogs and resilient cleanup', async({page, runtimeErrors}) => {
  await mount(page);
  const settings = page.getByTestId('speakers-camera-settings');

  await expect(settings.getByTestId('speakers-camera-output')).toContainText('Desk speakers');
  await expect(settings.getByTestId('speakers-camera-microphone')).toContainText('Desk microphone');
  await expect(settings.getByTestId('speakers-camera-camera')).toContainText('Front camera');
  await expect(settings.getByTestId('speakers-camera-meter')).toBeVisible();
  await expect(settings.getByTestId('speakers-camera-preview')).toBeVisible();
  await expect.poll(() => settings.getByTestId('speakers-camera-preview').locator('video').evaluate((video) => {
    return Boolean(video.srcObject);
  })).toBe(true);

  await settings.getByTestId('speakers-camera-output').click();
  const picker = page.getByTestId('speakers-camera-picker');
  await expect(picker).toBeVisible();
  await expect(picker).toHaveAttribute('role', 'dialog');
  await picker.getByTestId('speakers-camera-picker-device-speaker-b').click();
  await expect(picker).toHaveCount(0);
  await expect(settings.getByTestId('speakers-camera-output')).toContainText('Display speakers');

  await settings.getByTestId('speakers-camera-microphone').click();
  await page.getByTestId('speakers-camera-picker-device-mic-b').click();
  await expect(settings.getByTestId('speakers-camera-microphone')).toContainText('USB microphone');

  await settings.getByTestId('speakers-camera-camera').click();
  await page.getByTestId('speakers-camera-picker-device-camera-b').click();
  await expect(settings.getByTestId('speakers-camera-camera')).toContainText('Document camera');
  await expect.poll(() => page.evaluate(() => window.__speakersAndCameraVueE2E.getState().cameraRequests.length)).toBe(2);

  await page.evaluate(() => window.__speakersAndCameraVueE2E.denyNextCamera());
  await settings.getByTestId('speakers-camera-camera').click();
  await page.getByTestId('speakers-camera-picker-device-camera-a').click();
  await expect(settings.getByTestId('speakers-camera-preview-error')).toContainText('Camera permission denied');
  await settings.getByTestId('speakers-camera-preview-error').getByRole('button').click();
  await expect(settings.getByTestId('speakers-camera-preview')).toBeVisible();

  const acceptCalls = settings.getByTestId('speakers-camera-accept-calls');
  await expect(acceptCalls).toBeChecked();
  await settings.getByTestId('speakers-camera-accept-section').locator('label.row').click();
  await expect(acceptCalls).not.toBeChecked();
  await expect.poll(() => page.evaluate(() => window.__speakersAndCameraVueE2E.getState().authorizationChanges)).toEqual([
    {hash: 'current-session', next: {callRequestsDisabled: true}}
  ]);

  await page.evaluate(() => {
    window.__speakersAndCameraVueE2E.removeDevice('speaker-b');
    window.__speakersAndCameraVueE2E.dispatchDeviceChange();
  });
  await settings.getByTestId('speakers-camera-output').click();
  await expect(page.getByTestId('speakers-camera-picker-default').locator('input')).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('speakers-camera-picker')).toHaveCount(0);
  await expect(settings.getByTestId('speakers-camera-output')).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.__speakersAndCameraVueE2E.getState().settings.callDevices.speakerId)).toBe('');

  await page.evaluate(() => window.__speakersAndCameraVueE2E.destroy());
  await expect(settings).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__speakersAndCameraVueE2ECleanup)).toMatchObject({
    deviceListeners: 0
  });
  expect(runtimeErrors).toEqual([]);
});

for(const viewport of [
  {height: 844, name: 'phone', width: 390},
  {height: 1180, name: 'tablet', width: 820}
]) {
  test(`keeps ${viewport.name} settings and picker inside the viewport`, async({page, runtimeErrors}) => {
    await page.setViewportSize({height: viewport.height, width: viewport.width});
    await mount(page);
    const settings = page.getByTestId('speakers-camera-settings');
    const bounds = await settings.boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.width).toBeLessThanOrEqual(viewport.width);

    await settings.getByTestId('speakers-camera-microphone').click();
    const pickerBounds = await page.getByTestId('speakers-camera-picker').boundingBox();
    expect(pickerBounds.x).toBeGreaterThanOrEqual(0);
    expect(pickerBounds.width).toBeLessThanOrEqual(viewport.width);
    if(viewport.name === 'phone') expect(pickerBounds.y + pickerBounds.height).toBeCloseTo(viewport.height, 0);

    await page.keyboard.press('Escape');
    await page.evaluate(() => window.__speakersAndCameraVueE2E.destroy());
    expect(runtimeErrors).toEqual([]);
  });
}

test('mirrors settings and picker direction in RTL locales', async({page, runtimeErrors}) => {
  await mount(page, {rtl: true});
  const settings = page.getByTestId('speakers-camera-settings');
  await expect(settings).toHaveAttribute('dir', 'rtl');

  await settings.getByTestId('speakers-camera-camera').click();
  await expect(page.getByTestId('speakers-camera-picker-overlay')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId('speakers-camera-picker').getByRole('radio')).toHaveCount(3);

  await page.keyboard.press('Escape');
  await expect(settings.getByTestId('speakers-camera-camera')).toBeFocused();
  await page.evaluate(() => window.__speakersAndCameraVueE2E.destroy());
  expect(runtimeErrors).toEqual([]);
});
