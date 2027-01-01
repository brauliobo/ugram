import {chatWithBob, openChat, peerUser} from '../chat';
import {texts} from '../user';

it('M21: starts a bot from a link and uses commands, keyboards and inline results', async() => {
  const {server, user, alice} = await chatWithBob((world, alice, bob) => {
    const bot = world.addUser({
      firstName: 'Guide',
      username: 'guidebot',
      bot: true,
      botInlinePlaceholder: 'Find a place',
      botInfo: {
        commands: ['route', 'area'].map((command) => ({_: 'botCommand', pFlags: {}, command, description: command}))
      }
    });
    const text = 'https://t.me/guidebot?start=trip';
    world.send(bob.id, peerUser(alice), {text, entities: [{_: 'messageEntityUrl', offset: 0, length: text.length}]});
    world.botCallbackAnswers = ({data}) => ({
      _: 'messages.botCallbackAnswer', pFlags: {}, cache_time: 0, message: 'Stop ' + data[0]
    });
    world.inlineBotResults = ({query}) => ({
      results: [{
        _: 'botInlineResult', pFlags: {}, id: 'place', type: 'article', title: 'Visit ' + query,
        send_message: {_: 'botInlineMessageText', pFlags: {}, message: 'Directions to ' + query}
      }]
    });
  });
  await openChat(user, 'Bob');
  await user.click('.bubble a', 'guidebot');
  await user.see('.chat.active .chat-info', 'Guide');
  await user.click('.chat.active .chat-input-control-button:not(.hide)', 'START');
  const {params} = await server.request('messages.startBot');
  expect(params.start_param).toBe('trip');
  await user.see('.bubble.is-out', '/start trip');
  const bot = server.world.users.get(params.bot.user_id);
  const input = '.chat.active .input-message-input[data-peer-id]';
  await user.type(input, '/');
  await user.see('.commands-helper-list-element', '/area');
  expect(texts('.commands-helper-list-element-name')).toEqual(['/route', '/area']);
  const held = server.hold('messages.sendMessage');
  await user.click('.commands-helper-list-element', '/route');
  const command = await held.next();
  expect(command.params.message).toBe('/route');
  await user.gone('.commands-helper.is-visible');
  held.release();
  await user.see('.bubble.is-read', '/route');

  const url = 'https://example.com/guide';
  const buttons = [
    {_: 'keyboardButtonCallback', pFlags: {}, text: 'Next', data: new Uint8Array([7])},
    {_: 'keyboardButtonUrl', pFlags: {}, text: 'Map', url},
    {_: 'keyboardButtonUrlAuth', pFlags: {}, text: 'Login', url, button_id: 42}
  ];
  server.world.send(bot.id, peerUser(alice), {
    text: 'Plan', replyMarkup: {_: 'replyInlineMarkup', rows: [{_: 'keyboardButtonRow', buttons}]}
  });
  await user.click('.reply-markup-button', 'Next');
  await user.see('.toast', 'Stop 7');
  await user.gone('.toast.is-visible');
  expect((await user.see('a.reply-markup-button', 'Map')).href).toBe(url);
  await user.click('.reply-markup-button', 'Login');
  await user.see('.popup-confirmation', 'example.com');
  await user.click('.popup-confirmation input[type="checkbox"]');
  await user.click('.popup-confirmation .popup-button.primary');
  expect((await server.request('messages.declineUrlAuth')).params.url).toBe(url);
  expect(server.requestsOf('messages.acceptUrlAuth')).toHaveLength(0);
  await user.gone('.popup-confirmation');
  await user.click('.reply-markup-button', 'Login');
  await user.click('.popup-confirmation .popup-button.primary');
  expect((await server.request('messages.acceptUrlAuth')).params.button_id).toBe(42);
  server.world.send(bot.id, peerUser(alice), {
    text: 'Choose', replyMarkup: {
      _: 'replyKeyboardMarkup', pFlags: {single_use: true},
      rows: [{_: 'keyboardButtonRow', buttons: [{_: 'keyboardButton', pFlags: {}, text: 'Park'}]}]
    }
  });
  const keyboard = await user.see('.toggle-reply-markup:not(.hide)');
  keyboard.dispatchEvent(new MouseEvent('mouseover', {bubbles: true}));
  await user.click('.reply-keyboard-button', 'Park');
  await user.see('.bubble.is-out', 'Park');
  expect(server.requestsOf('messages.startBot')).toHaveLength(1);
  await user.type(input, '@guidebot Lake');
  await user.click('.inline-helper-result', 'Visit Lake');
  expect((await server.request('messages.sendInlineBotResult')).params.id).toBe('place');
  await user.see('.bubble.is-out', 'Directions to Lake');
});
