import {expect, test} from '../telegram';

test('shares a newly created bot with the requesting mini app only after confirmation', async({page, telegram, boot}) => {
  const {world} = telegram;
  const url = 'https://mini.example.com/app';
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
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
  }]]);
  world.send(bot.id, {_: 'peerUser', user_id: alice.id}, {text: 'Welcome'});
  await page.route(url + '**', (route) => route.fulfill({
    contentType: 'text/html',
    body: `<button>Create</button><output></output><script>
      const send = (eventType, eventData) => parent.postMessage(JSON.stringify({eventType, eventData}), '*');
      document.querySelector('button').onclick = () => send('web_app_request_chat', {req_id: 'create'});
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
  expect(telegram.requestsOf('messages.sendBotRequestedPeer')).toHaveLength(0);
  await frame.getByText('Create', {exact: true}).click();
  await page.getByTestId('create-bot-submit').click();
  await expect(frame.locator('output')).toContainText('requested_chat_sent');
  expect(telegram.requestsOf('bots.getRequestedWebViewButton')[0].params.bot.user_id).toBe(bot.id);
  expect(telegram.requestsOf('messages.sendBotRequestedPeer')[0].params).toMatchObject({
    webapp_req_id: 'create', button_id: 7, peer: {user_id: bot.id}
  });
});
