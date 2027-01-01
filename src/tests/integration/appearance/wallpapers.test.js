import {dismissToast} from '../settings/helpers';
import {chatWithBob} from '../chat';
import {defaultSampleWallPapers} from '../../telegramApi/world/settings';
import {extrasFor} from '../../telegramApi/world/extras';

it('installs a wallpaper, saves it to the account, syncs and resets the gallery', async() => {
  const {server, user} = await chatWithBob((world, alice) => {
    extrasFor(world).wallPapersByUser.set(alice.id, defaultSampleWallPapers(world));
  });
  await user.see('.chatlist-chat', 'Bob');
  await user.click('[data-navigation-id="settings"]');
  await user.click('[data-testid="settings-row-general"]');
  await user.click('[data-testid="general-chat-background"]');
  await user.click('.grid-item[data-id="2002"]');
  await user.see('.grid-item.active[data-id="2002"]');
  expect((await server.request('account.installWallPaper')).params.wallpaper.id).toBe(2002);
  await user.click('.chat-background-action', 'Save wallpaper');
  await dismissToast(user, 'Wallpaper saved');
  expect((await server.request('account.saveWallPaper')).params.unsave).toBe(false);
  await user.click('.chat-background-action', 'Sync wallpapers');
  await dismissToast(user, 'Wallpapers synced');
  expect((await server.request('account.getMultiWallPapers')).params.wallpapers[0].id).toBe(2001);
  await user.click('.chat-background-action', 'Reset all wallpapers');
  await user.click('.popup-confirmation .popup-button', 'Reset all wallpapers');
  await user.gone('.grid-item[data-id="2002"]');
  expect(server.requestsOf('account.resetWallPapers')).toHaveLength(1);
});
