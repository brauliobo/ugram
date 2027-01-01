import {boot} from '../app';
import {all} from '../user';
import {TelegramServer} from '../../telegramApi/server';
import {enableReactions, reactionsOf} from '../../telegramApi/world/reactions';

it('refreshes available reactions automatically when interface language changes', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  enableReactions(server.world, {
    reactions: [
      {emoticon: '👍', title: 'Like'},
      {emoticon: '❤️', title: 'Heart'}
    ],
    defaultReaction: '👍'
  });
  server.world.languages = [
    {
      _: 'langPackLanguage',
      pFlags: {official: true},
      name: 'German',
      native_name: 'Deutsch',
      lang_code: 'de',
      plural_code: 'de',
      strings_count: 100,
      translated_count: 100,
      translations_url: 'https://translations.telegram.org/de'
    }
  ];
  server.world.langStrings = {de: {LanguageName: 'Deutsch'}};

  const {user} = await boot({server, accounts: [alice]});

  await user.click('.sidebar-tools-button');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('[data-testid="settings-row-stickers"]');
  await user.click('[data-testid="stickers-quick-reaction"]');
  await user.see('[data-testid="quick-reaction-settings"]');
  await user.gone('[data-testid="quick-reaction-loading"]');
  expect(all('[data-testid="quick-reaction-option"] .quick-reaction-title').map((el) => el.textContent)).toEqual([
    'Like',
    'Heart'
  ]);

  const countBeforeLanguageSwitch = server.requestsOf('messages.getAvailableReactions').length;
  reactionsOf(server.world).available = reactionsOf(server.world).available.map((entry) => ({
    ...entry,
    title: entry.reaction === '👍' ? 'Gefällt mir' : 'Herz'
  }));

  await user.click('.sidebar-slider-item:last-child .sidebar-close-button');
  await user.gone('[data-testid="quick-reaction-settings"]');
  await user.click('.sidebar-slider-item:last-child .sidebar-close-button');
  await user.click('[data-testid="settings-row-language"]');
  await server.request('langpack.getLanguages');
  await user.click('[data-testid="language-option-de"] input');
  await server.request('langpack.getLangPack', (params) => params.lang_code === 'de');
  await server.request('messages.getAvailableReactions', () => (
    server.requestsOf('messages.getAvailableReactions').length > countBeforeLanguageSwitch
  ));

  await user.click('.sidebar-slider-item:last-child .sidebar-close-button');
  await user.gone('[data-testid="language-option-de"]');
  await user.click('[data-testid="settings-row-stickers"]');
  await user.click('[data-testid="stickers-quick-reaction"]');
  await user.see('[data-testid="quick-reaction-settings"]');
  await user.gone('[data-testid="quick-reaction-loading"]');
  await user.see('[data-testid="quick-reaction-option"] .quick-reaction-title', 'Gefällt mir');
  expect(all('[data-testid="quick-reaction-option"] .quick-reaction-title').map((el) => el.textContent)).toEqual([
    'Gefällt mir',
    'Herz'
  ]);
});
