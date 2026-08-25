import {expect, test as base} from '@playwright/test';

const SOURCE = /components\/popups\/(?:ChatPreviewPopup|chatPreview|vuePopupLifecycle)/;
const test = base.extend({
  runtimeErrors: async({page}, use) => {
    const errors = [];
    page.on('console', (message) => {
      if(message.type() === 'error' && SOURCE.test(message.text())) errors.push(message.text());
    });
    page.on('pageerror', (error) => {
      const message = error.stack || error.message;
      if(SOURCE.test(message)) errors.push(message);
    });
    await use(errors);
    expect(errors).toEqual([]);
  }
});

async function mount(page) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountChatPreviewE2E} = await import(modulePath);
    mountChatPreviewE2E();
  }, '/src/components/popups/chatPreviewE2eHarness.js');
}

test('renders messages and media, traps focus, closes with Escape, and cleans up', async({page, runtimeErrors}) => {
  await mount(page);
  await page.getByTestId('chat-preview-launcher').focus();
  await page.evaluate(() => window.__chatPreviewE2E.show());
  const popup = page.getByTestId('fixture-chat-preview');
  await expect(popup).toBeVisible();
  await expect(page.getByTestId('chat-preview-surface')).toBeFocused();
  await expect(page.getByTestId('chat-preview-message')).toHaveText('Release notes');
  await expect(page.getByTestId('chat-preview-media')).toHaveAttribute('src', /^data:image\/gif/);
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('chat-preview-unread')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('chat-preview-surface')).toBeFocused();
  await page.getByTestId('chat-preview-unread').click();
  await page.keyboard.press('Escape');
  await expect(popup).toBeHidden();
  await expect(page.getByTestId('chat-preview-launcher')).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.__chatPreviewE2E.calls)).toEqual([
    'mark-read',
    'before-destroy',
    'destroy'
  ]);
  expect(runtimeErrors).toEqual([]);
});

test('closes from the backdrop and exposes an accessible peer-labelled dialog', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__chatPreviewE2E.show());
  const popup = page.getByTestId('fixture-chat-preview');
  await expect(popup).toHaveAccessibleName('Preview: Ada Lovelace');
  await page.getByTestId('fixture-chat-preview-overlay').click({position: {x: 2, y: 2}});
  await expect(popup).toBeHidden();
  expect(runtimeErrors).toEqual([]);
});

test('preserves empty and error states', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__chatPreviewE2E.show({empty: true}));
  await expect(page.getByTestId('chat-preview-empty')).toHaveText('No messages here yet');
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__chatPreviewE2E.show({error: true}));
  await expect(page.getByRole('alert')).toHaveText('Preview unavailable');
  expect(runtimeErrors).toEqual([]);
});

test('inherits RTL direction without changing the anchored surface bounds', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__chatPreviewE2E.show({rtl: true}));
  const popup = page.getByTestId('fixture-chat-preview');
  await expect(popup).toHaveAttribute('dir', 'rtl');
  const box = await popup.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(800);
  expect(runtimeErrors).toEqual([]);
});

for(const viewport of [{name: 'phone', width: 390, height: 844}, {name: 'tablet', width: 820, height: 1180}]) {
  test(`centers the preview inside the ${viewport.name} viewport`, async({page, runtimeErrors}) => {
    await page.setViewportSize(viewport);
    await mount(page);
    await page.evaluate(() => window.__chatPreviewE2E.show({mobile: true}));
    const box = await page.getByTestId('fixture-chat-preview').boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(8);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width - 8);
    expect(box.y).toBeGreaterThanOrEqual(8);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height - 8);
    expect(Math.abs(box.x - (viewport.width - box.x - box.width))).toBeLessThanOrEqual(1);
    expect(runtimeErrors).toEqual([]);
  });
}
