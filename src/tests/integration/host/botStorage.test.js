import {TelegramServer} from '../../telegramApi/server';
import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {until} from '../user';

it('persists a Mini App key across closing and reopening the Mini App', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bot = server.world.addUser({
    firstName: 'MiniBot',
    username: 'minibot',
    bot: true,
    botMenuButton: {text: 'Open App', url: 'https://bot.example/app'}
  });
  server.world.send(bot.id, peerUser(alice), {text: 'Welcome'});

  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'MiniBot');

  const sendStorageCommand = async(iframe, eventType, eventData, expectedReplyType) => {
    const reply = new Promise((resolve) => {
      const onMessage = (event) => {
        const parsed = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if(parsed?.eventType === expectedReplyType && parsed.eventData?.req_id === eventData.req_id) {
          iframe.contentWindow.removeEventListener('message', onMessage);
          resolve(parsed.eventData);
        }
      };
      iframe.contentWindow.addEventListener('message', onMessage);
    });
    window.dispatchEvent(new MessageEvent('message', {
      source: iframe.contentWindow,
      origin: 'https://bot.example',
      data: JSON.stringify({eventType, eventData})
    }));
    return reply;
  };

  await user.see('.new-message-bot-commands', 'Open App');
  await user.click('.new-message-bot-commands');
  await user.click('.popup-confirmation .popup-button.primary');

  const firstFrame = await user.see('[data-testid="in-app-browser"] iframe');
  await until(server, 'iframe contentWindow ready', () => firstFrame.contentWindow);
  await sendStorageCommand(firstFrame, 'web_app_device_storage_save_key', {
    req_id: 'save-1',
    key: 'layout',
    value: 'compact'
  }, 'device_storage_key_saved');

  await user.click('[data-testid="in-app-browser"] button');
  await user.gone('[data-testid="in-app-browser"]');

  await user.click('.new-message-bot-commands');
  const secondFrame = await user.see('[data-testid="in-app-browser"] iframe');
  await until(server, 'reopened iframe contentWindow ready', () => secondFrame.contentWindow);
  const received = await sendStorageCommand(secondFrame, 'web_app_device_storage_get_key', {
    req_id: 'get-1',
    key: 'layout'
  }, 'device_storage_key_received');
  expect(received).toEqual({req_id: 'get-1', value: 'compact'});
});
