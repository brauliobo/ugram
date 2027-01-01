import {chatWithBob} from '../chat';

it('shows offline status on disconnect, clears it on reconnect, and discards late replies on logout', async() => {
  let stickers;
  const {server, user, alice, bob} = await chatWithBob((world, alice, bob, server) => {
    stickers = server.hold('messages.getStickerSet', ({stickerset}) =>
      stickerset._ === 'inputStickerSetEmojiGenericAnimations');
  });
  await user.see('.chatlist-chat', 'Bob');
  await server.request('communities.getJoinedCommunities');

  server.disconnect();
  await user.see('[data-testid="ugram-offline-banner"]');

  const holds = [
    server.hold('messages.getHistory', ({peer}) => peer.user_id === bob.id),
    server.hold('messages.getPinnedDialogs'),
    server.hold('communities.getJoinedCommunities'),
    stickers
  ];
  server.reconnect();
  await user.gone('[data-testid="ugram-offline-banner"]');

  await user.click('.chatlist-chat', 'Bob');
  await user.click('[data-navigation-id="settings"]');
  const requests = await Promise.all(holds.map((hold) => hold.next()));
  await user.click('[data-testid="settings-profile-more"]');
  await user.click('[data-testid="settings-profile-logout"]');
  await user.click('.popup-confirmation button', 'Log out');

  expect((await server.request('auth.logOut')).userId).toBe(alice.id);
  holds.forEach((hold) => hold.release());
  for(const request of requests) {
    expect(request.error).toMatchObject({code: 401, type: 'AUTH_KEY_UNREGISTERED'});
  }
});
