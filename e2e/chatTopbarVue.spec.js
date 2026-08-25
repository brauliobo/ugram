import {expect, test} from './fixtures';

async function mount(page, width) {
  await page.setViewportSize({width, height: 700});
  await page.goto('/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountChatTopbarE2E} = await import(modulePath);
    mountChatTopbarE2E();
  }, '/src/components/chat/topbarE2eHarness.js');
  await page.evaluate(() => {
    const host = document.querySelector('.topbar-e2e-host');
    host.style.setProperty('--detail-chrome-width', 'min(var(--chat-width), 100%)');
    host.querySelector('[data-testid="chat-topbar-more"]').classList.add('btn-menu-toggle', 'force-show-on-mobile');
  });
  await expect(page.getByTestId('chat-topbar')).toBeVisible();
}

async function destroy(page) {
  await page.evaluate(() => window.__chatTopbarVueE2E.destroy());
  await expect(page.getByTestId('chat-topbar')).toHaveCount(0);
}

test('keeps header actions semantic and topic-pinned identity current', async({page, runtimeErrors}) => {
  await mount(page, 1000);
  await page.getByTestId('chat-topbar-profile').focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('chat-topbar-back').click();
  await page.getByTestId('chat-topbar-search').click();
  await page.evaluate(() => window.__chatTopbarVueE2E.setTopic(2));
  await expect(page.getByTestId('chat-topbar-profile')).toContainText('Topic 2');
  await expect(page.getByTestId('chat-topbar-pinned')).toContainText('topic 2');
  expect(await page.evaluate(() => ({
    back: window.__chatTopbarVueE2E.back,
    profile: window.__chatTopbarVueE2E.profile,
    search: window.__chatTopbarVueE2E.search
  }))).toEqual({back: 1, profile: 1, search: 1});
  await destroy(page);
  expect(runtimeErrors).toEqual([]);
});

test('integrates the translation menu and restores its trigger interaction', async({page, runtimeErrors}) => {
  await mount(page, 1000);
  const trigger = page.getByTestId('chat-translation-menu-button');
  await trigger.click();
  await expect(page.getByTestId('chat-translation-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('chat-translation-menu')).toBeHidden();
  await expect(trigger).toBeFocused();
  await destroy(page);
  expect(runtimeErrors).toEqual([]);
});

test('preserves RTL ordering and desktop, tablet, and phone geometry', async({page, runtimeErrors}) => {
  await mount(page, 1000);
  const bounds = async() => page.getByTestId('chat-topbar').evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return {left: rect.left, width: rect.width};
  });
  expect((await bounds()).width).toBeCloseTo(720, 0);

  await page.evaluate(() => document.querySelector('.topbar-e2e-host').style.setProperty('--chat-width', '640px'));
  expect((await bounds()).width).toBeCloseTo(640, 0);

  await page.setViewportSize({width: 700, height: 700});
  expect((await bounds()).width).toBeCloseTo(640, 0);
  await page.setViewportSize({width: 390, height: 700});
  expect((await bounds()).width).toBeCloseTo(390, 0);
  await expect(page.getByTestId('chat-topbar-search')).toBeHidden();
  await expect(page.getByTestId('chat-topbar-more')).toBeVisible();

  await page.evaluate(() => window.__chatTopbarVueE2E.setRtl(true));
  const positions = await page.evaluate(() => ({
    actions: document.querySelector('[data-testid="chat-topbar-actions"]').getBoundingClientRect().left,
    profile: document.querySelector('[data-testid="chat-topbar-profile"]').getBoundingClientRect().left
  }));
  expect(positions.actions).toBeLessThan(positions.profile);
  await destroy(page);
  expect(runtimeErrors).toEqual([]);
});
