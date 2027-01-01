import {chatWithBob, openChat} from '../chat';

it('shows offline status on disconnect, clears it on reconnect, and logs out from settings', async() => {
  const {server, user} = await chatWithBob();
  await openChat(user, 'Bob');

  server.disconnect();
  await user.see('[data-testid="ugram-offline-banner"]');

  server.reconnect();
  await user.gone('[data-testid="ugram-offline-banner"]');

  await user.click('[data-navigation-id="settings"]');
  await server.request('messages.getStickerSet', ({stickerset}) => stickerset?._ === 'inputStickerSetEmojiGenericAnimations');
  await user.click('[data-testid="settings-profile-more"]');
  await user.click('[data-testid="settings-profile-logout"]');
  await user.click('.popup-confirmation button', 'Log out');

  await server.request('auth.logOut');
});
