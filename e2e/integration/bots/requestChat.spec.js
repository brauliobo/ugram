import {expect, test} from '../telegram';

test('shares selected users and newly created bots only after mini app approval', async({page, telegram, boot}) => {
  page.setDefaultTimeout(15000);
  const {world} = telegram;
  const url = 'https://mini.example.com/app';
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob'});
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello'});
  const bot = world.addUser({
    firstName: 'ShopBot', username: 'shop_bot', bot: true,
    botMenuButton: {text: 'Open App', url, sameOrigin: true}
  });
  bot.chatRequests = new Map([['create', {
    _: 'keyboardButtonRequestPeer', pFlags: {}, button_id: 7, text: 'Create', max_quantity: 1,
    peer_type: {
      _: 'requestPeerTypeCreateBot', pFlags: {bot_managed: true},
      suggested_name: 'Order Helper', suggested_username: 'order_helper'
    }
  }], ['user', {
    _: 'keyboardButtonRequestPeer', pFlags: {}, button_id: 8, text: 'Choose user', max_quantity: 1,
    peer_type: {_: 'requestPeerTypeUser', pFlags: {}, bot: false}
  }]]);
  world.send(bot.id, {_: 'peerUser', user_id: alice.id}, {text: 'Welcome'});
  await page.route(url + '**', (route) => route.fulfill({
    contentType: 'text/html',
    body: `<button>Create</button><button id="choose">Choose user</button><output></output><script>
      const send = (eventType, eventData) => parent.postMessage(JSON.stringify({eventType, eventData}), '*');
      document.querySelector('button').onclick = () => send('web_app_request_chat', {req_id: 'create'});
      document.querySelector('#choose').onclick = () => send('web_app_request_chat', {req_id: 'user'});
      window.onmessage = ({data}) => document.querySelector('output').append(data);
      send('web_app_ready');
    </script>`
  }));
  await boot([alice]);
  await page.locator('.chatlist-chat').filter({hasText: 'ShopBot'}).click();
  await page.locator('.new-message-bot-commands').filter({hasText: 'Open App'}).click();
  await page.getByRole('button', {name: 'Launch'}).click();
  const frame = page.frameLocator('[data-testid="in-app-browser"] iframe');
  await frame.getByText('Create', {exact: true}).click();
  await page.getByTestId('create-bot-popup').getByText('Cancel').click();
  await expect(frame.locator('output')).toContainText('requested_chat_failed');
  await expect(page.getByTestId('create-bot-popup')).toHaveCount(0);
  expect(telegram.requestsOf('messages.sendBotRequestedPeer')).toHaveLength(0);
  await frame.getByText('Create', {exact: true}).click();
  await page.getByTestId('create-bot-submit').click();
  await expect(frame.locator('output')).toContainText('requested_chat_sent');
  expect(telegram.requestsOf('bots.getRequestedWebViewButton')[0].params.bot.user_id).toBe(bot.id);
  expect(telegram.requestsOf('messages.sendBotRequestedPeer')[0].params).toMatchObject({
    webapp_req_id: 'create', button_id: 7, peer: {user_id: bot.id}
  });
  await frame.getByText('Choose user').click();
  const picker = page.locator('.popup-forward.active');
  await picker.locator('.row[data-peer-id]').filter({hasText: 'Bob'}).click();
  await picker.locator('.popup-footer-button').click();
  await expect(frame.locator('output')).toContainText('"eventType":"requested_chat_sent","eventData":{"req_id":"user"}');
  expect(telegram.requestsOf('messages.sendBotRequestedPeer')[1].params).toMatchObject({
    webapp_req_id: 'user', button_id: 8, requested_peers: [{user_id: bob.id}]
  });
});
