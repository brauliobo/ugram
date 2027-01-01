import {expect, test} from '../telegram';

test('drives the app by keyboard: quick switcher ranking, search, next chat, send and editable-field guards', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const work = world.addUser({firstName: 'Work', username: 'work', phone: '15550100002'});
  const workChat = world.addUser({firstName: 'Work Chat', username: 'workchat', phone: '15550100003'});
  const network = world.addUser({firstName: 'Network', username: 'network', phone: '15550100004'});

  world.send(network.id, {_: 'peerUser', user_id: alice.id}, {text: 'Network ping'});
  world.send(workChat.id, {_: 'peerUser', user_id: alice.id}, {text: 'Work Chat hello'});
  world.send(work.id, {_: 'peerUser', user_id: alice.id}, {text: 'Work exact'});

  await boot([alice]);
  await expect(page.locator('.chatlist-chat', {hasText: 'Work'}).first()).toBeVisible();

  // Bare Space outside editable fields opens global search; Escape closes it
  await page.locator('#column-center').click();
  await page.keyboard.press('Space');
  await expect(page.locator('.item-main.is-search-active')).toBeVisible();
  await expect(page.locator('#column-left.force-hide-large-content')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.item-main.is-search-active')).toHaveCount(0);

  // Ctrl+K opens Quick Switcher and ranks exact > prefix > substring matches
  await page.mouse.move(0, 0);
  await page.keyboard.press('Control+k');
  const switcherInput = page.getByTestId('quick-switcher-input');
  await expect(switcherInput).toBeFocused();
  await switcherInput.fill('work');

  await expect(page.getByTestId('quick-switcher-item-0')).toContainText('Work');
  await expect(page.getByTestId('quick-switcher-item-1')).toContainText('Work Chat');
  await expect(page.getByTestId('quick-switcher-item-2')).toContainText('Network');
  expect(telegram.requestsOf('messages.getDialogs').length).toBeGreaterThan(0);

  // ArrowDown + Enter opens the second hit (Work Chat)
  await expect(switcherInput).toBeFocused();
  await expect(page.getByTestId('quick-switcher-item-0')).toHaveClass(/is-selected/);
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('quick-switcher-item-1')).toHaveClass(/is-selected/);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('quick-switcher-popup')).toHaveCount(0);
  await expect(page.locator('.chat.active .chat-info .peer-title')).toContainText('Work Chat');

  // Inside an editable composer, Space and '?' type text instead of triggering shortcuts,
  // and Ctrl+K with a text selection does not open Quick Switcher; Enter sends the message
  const composer = page.locator('.chat.active .input-message-input[data-peer-id]');
  await composer.click();
  await page.keyboard.type('hello world?');
  await expect(page.locator('.item-main.is-search-active')).toHaveCount(0);
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+k');
  await expect(page.getByTestId('quick-switcher-popup')).toHaveCount(0);
  await expect(page.locator('.markup-tooltip.is-visible')).toBeVisible();
  await page.keyboard.press('Escape');

  await composer.click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(page.locator('.chat.active .bubble.is-out .translatable-message', {hasText: 'hello world?'})).toBeVisible();
  expect((await telegram.request('messages.sendMessage')).params.message).toBe('hello world?');

  // Outside editable fields: Alt+ArrowDown/Up navigates between chats, Ctrl+F searches in chat, '?' opens shortcuts
  await page.locator('.chat.active .bubbles').click();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(page.locator('.chat.active .chat-info .peer-title')).toHaveText('Work');
  await page.keyboard.press('Alt+ArrowDown');
  await expect(page.locator('.chat.active .chat-info .peer-title')).toHaveText('Network');
  await page.keyboard.press('Alt+ArrowUp');
  await expect(page.locator('.chat.active .chat-info .peer-title')).toHaveText('Work');

  await page.keyboard.press('Control+f');
  await expect(page.locator('.chat-search-sidebar-tab')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.chat-search-sidebar-tab')).toHaveCount(0);

  await page.locator('.chat.active .bubbles').click();
  await page.keyboard.press('?');
  await expect(page.locator('.sidebar-left')).toContainText('Keyboard Shortcuts');
});
