import {chatWithBob, openChat} from '../chat';
import {defaultSampleThemes, defaultSampleWallPapers, settingsState} from '../../telegramApi/world/settings';
import {extrasFor} from '../../telegramApi/world/extras';

it('previews a theme for both and a personal wallpaper, then sees the service messages', async() => {
  const {server, user} = await chatWithBob((world, alice) => {
    alice.premium = true;
    const [theme] = defaultSampleThemes();
    settingsState(world, alice.id).themes = [{...theme, emoticon: '🌊'}];
    extrasFor(world).wallPapersByUser.set(alice.id, defaultSampleWallPapers(world).slice(1));
  });
  await openChat(user, 'Bob');
  async function openPicker() {
    await user.click('.chat.active .topbar .chat-utils > .btn-menu-toggle:last-child');
    await user.click('.btn-menu.active .btn-menu-item', 'Change chat appearance');
    await user.see('.appearance[aria-busy="false"]', 'How does this look?');
  }
  await openPicker();
  await user.click('.appearance .choice', '🌊');
  expect(server.requestsOf('messages.setChatTheme')).toHaveLength(0);
  await user.click('.appearance button:not(:disabled)', 'Apply');
  await user.gone('.appearance');
  expect((await server.request('messages.setChatTheme')).params.theme.emoticon).toBe('🌊');
  await user.see('.bubble', 'You changed the chat theme');
  await openPicker();
  await user.click('.appearance .tile');
  await user.click('.appearance button', 'Set wallpaper for me');
  expect((await server.request('messages.setChatWallPaper')).params.wallpaper.id).toBe(2002);
  await user.see('.bubble', 'You set a new wallpaper');
  await user.gone('.appearance');
  await openPicker();
  await user.click('.appearance .tile');
  await user.click('.appearance button', 'Set wallpaper for both');
  await user.gone('.appearance');
  expect(server.requestsOf('messages.setChatWallPaper').at(-1).params.pFlags.for_both).toBe(true);
  await openPicker();
  await user.click('.appearance button', 'Reset chat wallpaper');
  await user.click('.appearance button', 'Apply');
  await user.gone('.appearance');
  expect(server.requestsOf('messages.setChatWallPaper').at(-1).params.wallpaper).toBeUndefined();
  await openPicker();
  await user.click('.appearance button', 'Reset to Defaults');
  await user.click('.appearance button', 'Apply');
  await user.gone('.appearance');
  expect(server.requestsOf('messages.setChatTheme').at(-1).params.theme._).toBe('inputChatThemeEmpty');
});
