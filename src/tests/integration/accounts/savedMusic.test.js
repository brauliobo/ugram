import {messages, peerUser} from '../chat';
import {aliceWithContacts, openDialog, openProfile} from '../groups/setup';
import {all} from '../user';

it('forwards saved profile music to each selected chat without adding a message to the profile chat', async() => {
  const {server, world, alice, user, bob, recipients, track} = await aliceWithContacts((world, {alice, bob, carol, dave}) => {
    const track = world.files.media.audio({title: 'Morning Song', performer: 'The Quartet'});
    const recipients = [carol, dave];
    bob.savedMusicList = [track];
    for(const peer of recipients) world.send(peer.id, peerUser(alice), {text: 'Hello from ' + peer.firstName});
    return {recipients, track};
  });

  const checkProfileChat = async() => {
    await user.see('.chat.active .bubble', 'Hello Alice');
    expect(messages()).toEqual(['Hello Alice']);
    expect(all('.chat.active .bubble[data-mid]')).toHaveLength(1);
  };
  await openDialog(user, 'Bob');
  await checkProfileChat();
  await openProfile(user);
  await user.click('[data-profile-action="saved-music"]', 'Morning Song');
  await user.contextMenu('#column-right .audio', 'Morning Song');
  const saved = await server.request('users.getSavedMusic');
  expect(saved.params.id.user_id).toBe(bob.id);
  await user.click('.btn-menu.active .btn-menu-item', 'Forward');
  for(const peer of recipients) await user.click('.popup-forward-recipient', peer.firstName);
  await user.see('[data-testid="forward-send-count"]', '2');
  await user.click('.simple-message-input-confirm');
  await user.gone('.popup-forward-recipient');
  await checkProfileChat();

  for(const peer of recipients) {
    const {params} = await server.request('messages.sendMedia', ({peer: target}) => target.user_id === peer.id);
    expect(String(params.media.id.id)).toBe(track.id);
    await openDialog(user, peer.firstName);
    await user.see('.chat.active .bubble.is-out.is-sent .audio', 'Morning Song');
    expect(world.history(peer.id, peerUser(alice))[0].media.document.id).toBe(track.id);
  }
  await openDialog(user, 'Bob');
  await checkProfileChat();
  expect(world.history(alice.id, peerUser(bob))).toHaveLength(1);
});
