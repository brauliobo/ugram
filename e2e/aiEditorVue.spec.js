import {expect, test as base} from '@playwright/test';

const SOURCE = /aiEditorPopup|AiEditorPopup|CreateTonePopup|ViewTonePopup|vuePopupLifecycle/;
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
    const {mountAiEditorE2E} = await import(modulePath);
    mountAiEditorE2E();
  }, '/src/components/popups/aiEditorPopup/e2eHarness.js');
}

test('traps focus, retries an error, applies the diff result and restores caller focus', async({page, runtimeErrors}) => {
  await mount(page);
  await page.getByTestId('ai-editor-launcher').focus();
  await page.evaluate(() => {
    window.__aiEditorE2E.show({error: true});
  });
  await expect(page.getByTestId('fixture-ai-editor')).toBeVisible();
  await expect(page.getByTestId('fixture-ai-editor').getByRole('button', {name: /close/i})).toBeFocused();
  await page.getByTestId('ai-editor-tab-fix').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByTestId('ai-editor-compose-retry').click();
  await expect(page.getByText('Corrected diff')).toBeVisible();
  await page.getByTestId('ai-editor-apply').click();
  await expect(page.getByTestId('fixture-ai-editor')).toBeHidden();
  await expect(page.getByTestId('ai-editor-launcher')).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.__aiEditorE2E.calls)).toContain('apply:Corrected result');
  expect(runtimeErrors).toEqual([]);
});

test('creates a tone with native validation and shows view-tone examples, limits and save behavior', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(async() => {
    await window.__aiEditorE2E.showCreate();
  });
  await expect(page.getByTestId('fixture-create-tone')).toBeVisible();
  const submit = page.getByTestId('create-tone-submit');
  await expect(submit).toBeDisabled();
  await page.getByTestId('create-tone-name').fill('Friendly');
  await page.getByTestId('create-tone-instructions').fill('Sound encouraging');
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect.poll(() => page.evaluate(() => window.__aiEditorE2E.calls)).toContain('create:Friendly');

  await page.evaluate(async() => {
    await window.__aiEditorE2E.showView();
  });
  await expect(page.getByText('Before 1')).toBeVisible();
  await page.getByTestId('view-tone-another-example').click();
  await expect(page.getByText('After 2')).toBeVisible();
  await page.getByTestId('view-tone-submit').click();
  await expect.poll(() => page.evaluate(() => window.__aiEditorE2E.calls)).toContain('save-tone');

  await page.evaluate(async() => {
    await window.__aiEditorE2E.showView({limit: true});
  });
  await expect(page.getByTestId('view-tone-limit')).toBeVisible();
  await expect(page.getByTestId('view-tone-submit')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});

test('keeps editor and nested tone surfaces RTL and within a tablet viewport', async({page, runtimeErrors}) => {
  await page.setViewportSize({width: 820, height: 1180});
  await mount(page);
  await page.evaluate(() => {
    window.__aiEditorE2E.show({rtl: true});
  });
  await expect(page.getByTestId('fixture-ai-editor')).toHaveAttribute('dir', 'rtl');
  await page.keyboard.press('Escape');
  await page.evaluate(async() => {
    await window.__aiEditorE2E.showView({rtl: true});
  });
  await expect(page.getByTestId('fixture-view-tone')).toHaveAttribute('dir', 'rtl');
  const box = await page.getByTestId('fixture-view-tone').boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(419);
  expect(box.width).toBeLessThanOrEqual(421);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(820);
  expect(runtimeErrors).toEqual([]);
});

for(const viewport of [
  {name: 'desktop', width: 1280, height: 800},
  {name: 'phone', width: 390, height: 844}
]) {
  test(`fits the ${viewport.name} viewport`, async({page, runtimeErrors}) => {
    await page.setViewportSize(viewport);
    await mount(page);
    await page.evaluate(() => {
      window.__aiEditorE2E.show();
    });
    const box = await page.getByTestId('fixture-ai-editor').boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    expect(runtimeErrors).toEqual([]);
  });
}
