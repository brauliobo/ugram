import {expect, test} from './fixtures';

async function mount(page) {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async() => {
    const {mountChecklistBubbleE2E} = await import('/src/components/chat/checklistBubbleE2eHarness.js');
    mountChecklistBubbleE2E();
  });
}

test('updates and activates native checklist tasks without sending on render', async({page, runtimeErrors}) => {
  await mount(page);
  const checklist = page.getByTestId('checklist-bubble');
  const first = checklist.getByRole('button').first();

  await expect(checklist).toContainText('Release checklist');
  await expect(first).toHaveAttribute('aria-pressed', 'false');
  await first.press('Enter');
  await expect.poll(() => page.evaluate(() => window.__checklistBubbleE2E.log)).toContain('toggle:1:complete');

  await page.evaluate(() => window.__checklistBubbleE2E.complete());
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await first.click();
  await expect.poll(() => page.evaluate(() => window.__checklistBubbleE2E.log)).toContain('toggle:1:uncomplete');
  expect(runtimeErrors).toEqual([]);
});

test('keeps forwarded and premium restrictions in the native checklist', async({page, runtimeErrors}) => {
  await mount(page);
  const first = page.getByTestId('checklist-bubble').getByRole('button').first();

  await page.evaluate(() => window.__checklistBubbleE2E.forward());
  await first.click();
  await expect.poll(() => page.evaluate(() => window.__checklistBubbleE2E.log)).toContain('toast:ChecklistReadonlyForwarded');

  await page.evaluate(() => {
    window.__checklistBubbleE2E.setPremium(false);
    window.__checklistBubbleE2E.complete();
  });
  await first.click();
  await expect.poll(() => page.evaluate(() => window.__checklistBubbleE2E.log)).toContain('premium');
  expect(runtimeErrors).toEqual([]);
});

test('keeps checklist geometry usable on phone and tablet widths', async({page, runtimeErrors}) => {
  for(const viewport of [{height: 844, width: 390}, {height: 1180, width: 820}]) {
    await page.setViewportSize(viewport);
    await mount(page);
    const box = await page.getByTestId('checklist-bubble').boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(200);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    await page.evaluate(() => window.__checklistBubbleE2E.destroy());
  }
  expect(runtimeErrors).toEqual([]);
});
