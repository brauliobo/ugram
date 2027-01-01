import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';

it('loads the remote language catalog in settings, filters it, and switches locale', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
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
    },
    {
      _: 'langPackLanguage',
      pFlags: {rtl: true},
      name: 'Arabic',
      native_name: 'العربية',
      lang_code: 'ar',
      plural_code: 'ar',
      strings_count: 100,
      translated_count: 90,
      translations_url: 'https://translations.telegram.org/ar'
    }
  ];
  server.world.langStrings = {de: {LanguageName: 'Deutsch'}};

  const {user} = await boot({server, accounts: [alice]});

  await user.click('.sidebar-tools-button');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('[data-testid="settings-row-language"]');

  await server.request('langpack.getLanguages');
  await user.see('[data-testid="language-translation-settings"]', 'Telegram Premium');
  await user.see('[data-testid="language-option-de"]', 'Deutsch');
  await user.see('[data-testid="language-option-ar"]', 'العربية');

  await user.type('[data-testid="language-search"]', 'arab');
  await user.gone('[data-testid="language-option-de"]');
  await user.see('[data-testid="language-option-ar"]', 'العربية');

  await user.type('[data-testid="language-search"]', '');
  await user.click('[data-testid="language-option-de"] input');
  const langReq = await server.request('langpack.getLangPack', (params) => params.lang_code === 'de');
  expect(langReq.params.lang_code).toBe('de');
  await user.see('[data-testid="language-option-de"] input:checked');
});
