import {chatWithBob, openChat, peerUser} from '../chat';

it('matches the browser code before allowing a website login', async() => {
  const url = 'https://example.com/login';
  const {user, server} = await chatWithBob((world, alice) => {
    const bot = world.addUser({firstName: 'Guide', bot: true});
    world.loginMatch = {url, codes: ['12', '34', '56'], correct: '34', first: true};
    const buttons = [{_: 'keyboardButtonUrlAuth', pFlags: {}, text: 'Login', url, button_id: 42}];
    world.send(bot.id, peerUser(alice), {
      text: 'Sign in', replyMarkup: {_: 'replyInlineMarkup', rows: [{_: 'keyboardButtonRow', buttons}]}
    });
  });
  await openChat(user, 'Guide');
  await user.click('.reply-markup-button', 'Login');
  await user.see('.popup-login-match', 'Choose the code shown on example.com');
  await user.click('.popup-login-match .popup-button', '34');
  await user.see('.popup-confirmation', 'example.com');
  expect((await server.request('messages.checkUrlAuthMatchCode')).params.match_code).toBe('34');
  expect(server.requestsOf('messages.acceptUrlAuth')).toHaveLength(0);
  await user.click('.popup-confirmation .popup-button.primary');
  expect((await server.request('messages.acceptUrlAuth')).params.match_code).toBe('34');
});
