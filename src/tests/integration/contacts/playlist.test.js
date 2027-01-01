import {dismissToast, openSettings} from '../settings/helpers';
import {chatWithBob} from '../chat';
import {texts} from '../user';

it('reorders profile music, removes a saved song and refreshes the remaining track for download', async() => {
  const {server, user, alice} = await chatWithBob((world, alice) => {
    alice.savedMusicList = ['Morning', 'Evening'].map((title) => world.files.media.audio({title}));
  });
  const [first, second] = alice.savedMusicList;
  await openSettings(user);
  await user.click('[data-testid="settings-profile-more"]');
  await user.click('[data-testid="settings-profile-music"]');
  const row = '#column-right .audio';
  await user.see(row, 'Evening');
  await user.contextMenu(row, 'Morning');
  await user.click('.btn-menu.active .btn-menu-item', 'Move down');
  const move = await server.request('account.saveMusic', (params) => !!params.after_id);
  expect(String(move.params.id.id)).toBe(first.id);
  expect(String(move.params.after_id.id)).toBe(second.id);
  await user.see(row + ':last-child', 'Morning');
  expect(texts(row)[0]).toContain('Evening');
  await user.contextMenu(row, 'Morning');
  await user.click('.btn-menu.active .btn-menu-item', 'Remove from My Profile');
  const removed = await server.request('account.saveMusic', (params) => params.pFlags?.unsave);
  expect(String(removed.params.id.id)).toBe(first.id);
  await user.gone(row, 'Morning');
  await dismissToast(user, 'Music removed');
  expect(alice.savedMusicList).toHaveLength(1);
  const [remaining] = alice.savedMusicList;
  server.world.files.media.expire(remaining);
  await user.contextMenu(row, 'Evening');
  await user.click('.btn-menu.active .btn-menu-item', 'Download');
  const refresh = await server.request('users.getSavedMusicByID');
  expect(String(refresh.params.documents[0].id)).toBe(remaining.id);
});
