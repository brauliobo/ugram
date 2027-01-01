import {expect, test} from '../telegram';
import {setDialogFilter} from '../../../src/tests/telegramApi/world/chatlist';

async function box(locator) {
  const b = await locator.boundingBox();
  expect(b).not.toBeNull();
  return {...b, right: b.x + b.width, bottom: b.y + b.height};
}

async function expectInsideViewport(locator, {width, height}) {
  let lastBox;
  await expect.poll(async() => {
    const b = await locator.boundingBox();
    if(!b) {
      lastBox = null;
      return false;
    }
    lastBox = {...b, right: b.x + b.width, bottom: b.y + b.height};
    return lastBox.x >= -1 && lastBox.y >= -1 && lastBox.right <= width + 1 && lastBox.bottom <= height + 1;
  }, {
    message: () => `Expected element inside ${width}x${height}, got ${JSON.stringify(lastBox)}`
  }).toBe(true);
  return lastBox;
}

test('resizes desktop to tablet to phone, unwinds nested overlays newest first, and preserves chat on settings return', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', username: 'boblayout', phone: '15550100002'});
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Desktop message stays mounted'});
  world.send(alice.id, {_: 'peerUser', user_id: bob.id}, {text: 'Reply from Alice'});
  setDialogFilter(world, alice.id, 2, {title: 'Work', include_peers: [{_: 'peerUser', user_id: bob.id}]}, {notify: false});

  await page.setViewportSize({width: 1280, height: 800});
  await boot([alice]);

  await expect(page.locator('#column-left')).toBeVisible();
  await expect(page.locator('#folders-sidebar .folders-sidebar__menu-button.is-first')).toHaveCount(0);
  await expect(page.locator('.ugram-sidebar-bottom-bar')).toBeVisible();

  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  await expect(page.locator('.chat.active .chat-info .peer-title')).toContainText('Bob');
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Desktop message stays mounted'})).toBeVisible();

  // Desktop: left list and chat panes sit side by side inside the viewport without overlap or overflow
  const desktopLeft = await expectInsideViewport(page.locator('#column-left'), {width: 1280, height: 800});
  const desktopCenter = await expectInsideViewport(page.locator('#column-center'), {width: 1280, height: 800});
  await expectInsideViewport(page.locator('.ugram-sidebar-bottom-bar'), {width: 1280, height: 800});
  expect(desktopLeft.right).toBeLessThanOrEqual(desktopCenter.x + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);

  // Top-left menu opens cleanly and closes on Escape
  await page.locator('#column-left .sidebar-tools-button').first().click();
  await expect(page.locator('.btn-menu.active')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.btn-menu.active')).toHaveCount(0);

  // Bottom navigation bar opens Contacts, then returns to Chats
  const bottomBar = page.locator('.ugram-sidebar-bottom-bar');
  await expect(bottomBar.getByRole('button', {name: 'Chats'})).toHaveAttribute('aria-current', 'page');
  await bottomBar.getByRole('button', {name: 'Contacts'}).click();
  await expect(page.getByTestId('contacts-tab')).toBeVisible();
  await expect(bottomBar.getByRole('button', {name: 'Contacts'})).toHaveAttribute('aria-current', 'page');
  await bottomBar.getByRole('button', {name: 'Chats'}).click();
  await expect(page.getByTestId('contacts-tab')).toHaveCount(0);
  await expect(bottomBar.getByRole('button', {name: 'Chats'})).toHaveAttribute('aria-current', 'page');

  // Opening right info sidebar docks cleanly alongside the chat and closes with Escape
  await page.getByRole('button', {name: 'Toggle info sidebar'}).click();
  await expect(page.locator('body')).toHaveClass(/is-right-column-shown/);
  await expect.poll(async() => (await box(page.locator('#column-right'))).right).toBeLessThanOrEqual(1281);
  const centerWithRight = await expectInsideViewport(page.locator('#column-center'), {width: 1280, height: 800});
  const rightPane = await expectInsideViewport(page.locator('#column-right'), {width: 1280, height: 800});
  expect(centerWithRight.right).toBeLessThanOrEqual(rightPane.x + 1);
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).not.toHaveClass(/is-right-column-shown/);
  await expect(page.locator('#column-right')).toHaveAttribute('inert', '');

  // Mark the mounted bubble DOM node, open Settings from the tools menu -> Keyboard Shortcuts, then return without re-rendering chat
  const bobHistoryCount = telegram.requestsOf('messages.getHistory').length;
  await page.evaluate(() => {
    window.__s02BubbleNode = document.querySelector('.chat.active .bubble[data-mid]');
  });
  await page.locator('#column-left .sidebar-tools-button').first().click();
  const menu = page.locator('.btn-menu.active');
  await expect(menu).toBeVisible();
  for(const label of ['Saved Messages', 'My Stories', 'Contacts', 'Settings', 'More']) {
    await expect(menu.locator('.btn-menu-item', {hasText: label}).first()).toBeVisible();
  }
  await menu.locator('.btn-menu-item', {hasText: 'Settings'}).click();
  await expect(page.locator('.btn-menu.active')).toHaveCount(0);
  await expect(page.getByTestId('settings-overview')).toBeVisible();
  await expect(bottomBar.getByRole('button', {name: 'Settings'})).toHaveAttribute('aria-current', 'page');

  await page.getByRole('button', {name: /Keyboard Shortcuts/}).click();
  await expect(page.getByTestId('keyboard-shortcuts')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('keyboard-shortcuts')).toHaveCount(0);
  await expect(page.getByTestId('settings-overview')).toBeVisible();

  await bottomBar.getByRole('button', {name: 'Chats'}).click();
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Desktop message stays mounted'})).toBeVisible();
  const preserved = await page.evaluate(() => {
    const current = document.querySelector('.chat.active .bubble[data-mid]');
    return current === window.__s02BubbleNode && current?.isConnected;
  });
  expect(preserved).toBe(true);
  expect(telegram.requestsOf('messages.getHistory').length).toBe(bobHistoryCount);

  // Nested overlays close newest first on Escape
  await page.locator('.chat.active .bubble.is-date:not(.is-sticky):not(.is-fake) .bubble-content').click();
  const datePicker = page.getByTestId('date-picker-popup');
  await expect(datePicker).toBeVisible();
  await expectInsideViewport(datePicker, {width: 1280, height: 800});

  await datePicker.locator('.date-picker-multiselect').click();
  await datePicker.locator('.date-picker-month-date:not([disabled])').first().click();
  await page.getByTestId('date-picker-confirm').click();
  await expect(page.locator('.popup-confirmation')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.locator('.popup-confirmation')).toHaveCount(0);
  await expect(datePicker).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(datePicker).toHaveCount(0);
  await expect(page.locator('.chat.active .chat-info .peer-title')).toContainText('Bob');

  // Resize desktop -> tablet (660px): bottom bar hides/moves to header menu, chat fits inside 660x800
  await page.setViewportSize({width: 660, height: 800});
  await expect(page.locator('.ugram-sidebar-bottom-bar')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('#folders-sidebar')).toBeHidden();
  await expectInsideViewport(page.locator('#column-center'), {width: 660, height: 800});
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(660);

  // Open floating drawer from topbar back button on tablet, verify header menu & bounds, then dismiss via scrim overlay
  await page.locator('.chat.active .topbar').getByRole('button', {name: /Back|Close/}).click();
  await expect(page.locator('body')).toHaveClass(/is-left-column-shown/);
  await expect.poll(async() => (await box(page.locator('#column-left'))).x).toBeGreaterThanOrEqual(-1);
  await expect(page.locator('#column-left .sidebar-tools-button').first()).toBeVisible();
  await expectInsideViewport(page.locator('#column-left'), {width: 660, height: 800});
  await page.locator('.sidebar-left-overlay').click({position: {x: 550, y: 400}});
  await expect(page.locator('body')).not.toHaveClass(/is-left-column-shown/);

  await page.locator('.chat.active .bubble.is-date:not(.is-sticky):not(.is-fake) .bubble-content').click();
  await expect(datePicker).toBeVisible();
  await expectInsideViewport(datePicker, {width: 660, height: 800});
  await page.keyboard.press('Escape');
  await expect(datePicker).toHaveCount(0);

  // Resize tablet -> phone: single-pane mobile view fits 390x844 and popup fits inside phone viewport
  await page.setViewportSize({width: 390, height: 844});
  await expect(page.locator('.ugram-sidebar-bottom-bar')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('#column-center')).toBeVisible();
  await expectInsideViewport(page.locator('#column-center'), {width: 390, height: 844});
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.locator('.chat.active .bubble.is-date:not(.is-sticky):not(.is-fake) .bubble-content').click();
  await expect(datePicker).toBeVisible();
  await expectInsideViewport(datePicker, {width: 390, height: 844});
  await page.keyboard.press('Escape');
  await expect(datePicker).toHaveCount(0);

  await page.locator('.chat.active .topbar').getByRole('button', {name: /Back|Close/}).click();
  await expect(page.locator('#column-left')).toBeVisible();
  await expect.poll(async() => (await box(page.locator('#column-left'))).x).toBeGreaterThanOrEqual(-1);
  await expectInsideViewport(page.locator('#column-left'), {width: 390, height: 844});
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  // Resize back to desktop: list, chat, and bottom toolbar return cleanly
  await page.setViewportSize({width: 1280, height: 800});
  await expect(page.locator('#column-left')).toBeVisible();
  await expect(page.locator('#column-center')).toBeVisible();
  await expect(page.locator('.ugram-sidebar-bottom-bar')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
});
