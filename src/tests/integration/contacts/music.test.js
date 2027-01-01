import {dismissToast} from '../settings/helpers';
import {chatWithBob, openChat} from '../chat';

it('adds music from a message and shows that it is already saved', async() => {
  const {server, user, alice} = await chatWithBob((world, alice, bob) => {
    world.files.media.sendAudio(bob, alice, {title: 'Morning'});
  });
  await openChat(user, 'Bob');
  await user.contextMenu('.bubble .audio', 'Morning');
  await user.click('.chat-contextmenu.active .btn-menu-item', 'Add to My Profile');
  await server.request('account.getSavedMusicIds');
  const added = await server.request('account.saveMusic');
  await dismissToast(user, 'Music added');
  expect(String(added.params.id.id)).toBe(alice.savedMusicList[0].id);
  await user.gone('.chat-contextmenu.active');
  await user.contextMenu('.bubble .audio', 'Morning');
  await user.see('.chat-contextmenu.active .btn-menu-item', 'Remove from My Profile');
});
