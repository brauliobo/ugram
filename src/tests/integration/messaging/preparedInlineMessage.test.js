import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';

it('shares a Mini App prepared inline message into a chosen chat', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const shopBot = world.addUser({
    firstName: 'Shop Bot',
    username: 'shopbot',
    bot: true,
    botHasMainApp: true
  });
  world.mainWebViewUrl = 'https://shop.example/app';
  world.preparedInlineMessages = new Map([
    [`${shopBot.id}:prep-1`, {
      queryId: '9101',
      peerTypes: [{_: 'inlineQueryPeerTypePM'}],
      result: {
        _: 'botInlineResult',
        pFlags: {},
        id: 'offer-1',
        type: 'article',
        title: 'Holiday Voucher',
        send_message: {
          _: 'botInlineMessageText',
          pFlags: {},
          message: 'Claim your Holiday Voucher!'
        }
      }
    }]
  ]);
  const appUrl = 'https://t.me/shopbot?startapp=launch';
  world.send(bob.id, peerUser(alice), {
    text: `Open ${appUrl}`,
    entities: [{_: 'messageEntityUrl', offset: 5, length: appUrl.length}]
  });

  const {user} = await boot({server, accounts: [alice]});

  await openChat(user, 'Bob');
  await user.click('.chat.active .bubble .translatable-message a');

  await user.see('.popup-peer .popup-button', 'Launch');
  await user.click('.popup-peer .popup-button', 'Launch');

  await server.request('messages.requestMainWebView', (p) => p.bot?.user_id === shopBot.id);
  await user.see('.web-app-body iframe');

  const iframe = document.querySelector('.web-app-body iframe');
  window.dispatchEvent(new MessageEvent('message', {
    source: iframe.contentWindow,
    origin: 'https://shop.example',
    data: JSON.stringify({eventType: 'web_app_send_prepared_message', eventData: {id: 'prep-1'}})
  }));

  await server.request('messages.getPreparedInlineMessage', (p) => p.id === 'prep-1');
  await user.see('[data-testid="web-app-prepared-message-popup-content"]', 'Claim your Holiday Voucher!');
  await user.click('[data-testid="prepared-message-share"]');

  await user.see('.popup-forward .row[data-peer-id]', 'Bob');
  await user.click('.popup-forward .row[data-peer-id]', 'Bob');

  const sendReq = await server.request('messages.sendInlineBotResult');
  expect(String(sendReq.params.query_id)).toBe('9101');
  expect(sendReq.params.id).toBe('offer-1');
  await user.see('.chat.active .bubble.is-out .translatable-message', 'Claim your Holiday Voucher!');
});
