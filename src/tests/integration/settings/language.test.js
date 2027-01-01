import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {closeActiveLeftTab, closeSettings, openSettings, toggleCheckbox} from './helpers';

it('switches interface language, handles unsupported pack and live updates, toggles spellcheck and updates time format', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  world.send(bob.id, peerUser(alice), {text: 'Schedule check'});

  world.langCatalog = [{
    _: 'langPackLanguage',
    pFlags: {official: true},
    name: 'English',
    native_name: 'English',
    lang_code: 'en',
    plural_code: 'en',
    strings_count: 100,
    translated_count: 100,
    translations_url: 'https://translations.telegram.org/en/'
  }, {
    _: 'langPackLanguage',
    pFlags: {official: true},
    name: 'Spanish',
    native_name: 'Español',
    lang_code: 'es',
    plural_code: 'es',
    strings_count: 100,
    translated_count: 100,
    translations_url: 'https://translations.telegram.org/es/'
  }, {
    _: 'langPackLanguage',
    pFlags: {rtl: true},
    name: 'Arabic',
    native_name: 'العربية',
    lang_code: 'ar',
    plural_code: 'ar',
    strings_count: 100,
    translated_count: 100,
    translations_url: 'https://translations.telegram.org/ar/'
  }, {
    _: 'langPackLanguage',
    pFlags: {},
    name: 'Broken Pack',
    native_name: 'Broken',
    lang_code: 'xx',
    plural_code: 'en',
    strings_count: 10,
    translated_count: 1,
    translations_url: 'https://translations.telegram.org/xx/'
  }];
  world.unsupportedLangs = new Set(['xx']);
  world.langVersions = {en: 1, es: 1, ar: 1};
  world.langStrings = {
    es: {
      LanguageName: 'Español',
      TranslateMessages: 'Traducir mensajes',
      Search: 'Buscar'
    },
    ar: {
      TranslateMessages: 'ترجمة الرسائل',
      Search: 'بحث'
    }
  };

  const {user} = await boot({server, accounts: [alice]});

  await user.click('.chatlist-chat', 'Bob');
  await user.see('.bubble .translatable-message', 'Schedule check');

  await openSettings(user);
  await user.click('[data-testid="settings-row-language"]');
  await user.see('[data-testid="language-settings"][data-language-load-error="false"]');
  await server.request('langpack.getLanguages');

  // Filter catalog by search input, then clear.
  await user.type('[data-testid="language-search"]', 'Spanish');
  await user.see('[data-testid="language-option-es"]');
  await user.gone('[data-testid="language-option-en"]');
  await user.type('[data-testid="language-search"]', '');
  await user.see('[data-testid="language-option-en"]');

  // Unsupported language sets inline load error flag cleanly without crashing.
  (await user.see('[data-testid="language-option-xx"] input')).click();
  await server.request('langpack.getLangPack', (p) => p.lang_code === 'xx');
  await user.see('[data-testid="language-settings"][data-language-load-error="true"]');

  // Switch to Spanish: UI strings change immediately and error flag resets.
  (await user.see('[data-testid="language-option-es"] input')).click();
  await server.request('langpack.getLangPack', (p) => p.lang_code === 'es');
  await user.see('[data-testid="language-settings"][data-language-load-error="false"]');
  await user.see('[data-testid="language-translation-settings"]', 'Traducir mensajes');

  // Live updateLangPack push updates strings without reload.
  world.publish(alice.id, {
    _: 'updateLangPack',
    difference: {
      _: 'langPackDifference',
      lang_code: 'es',
      from_version: 1,
      version: 2,
      strings: [{_: 'langPackString', key: 'TranslateMessages', value: 'Traducir chats'}]
    }
  });
  await user.see('[data-testid="language-translation-settings"]', 'Traducir chats');

  // updateLangPackTooLong fetches langpack.getDifference and applies updated strings.
  world.langStrings.es.TranslateMessages = 'Traducir conversaciones';
  world.langVersions.es = 3;
  world.publish(alice.id, {_: 'updateLangPackTooLong', lang_code: 'es'});
  const diffReq = await server.request('langpack.getDifference', (p) => p.lang_code === 'es');
  expect(diffReq.params.from_version).toBe(2);
  await user.see('[data-testid="language-translation-settings"]', 'Traducir conversaciones');

  // Toggle spellcheck off and on -> updates DOM spellcheck attribute on root and composer.
  await toggleCheckbox(user, '[data-testid="language-spellcheck-enabled"]', false);
  expect(document.documentElement.getAttribute('spellcheck')).toBe('false');
  expect((await user.see('.input-message-input')).getAttribute('spellcheck')).toBe('false');

  await toggleCheckbox(user, '[data-testid="language-spellcheck-enabled"]', true);
  expect(document.documentElement.getAttribute('spellcheck')).toBe('true');

  // Return to Overview, verify persisted Spanish selection on reopen, then switch time format in General Settings.
  await closeActiveLeftTab(user);
  await user.see('[data-testid="settings-row-language"]', 'Español');

  await user.click('[data-testid="settings-row-general"]');
  await user.see('[data-testid="general-settings"]');
  (await user.see('[data-testid="general-time-h12"] input')).click();
  await user.see('[data-testid="general-time-h12"]', 'M');
  expect((await user.see('[data-testid="general-time-h12"]')).textContent).toMatch(/AM|PM/i);
  const bubbleTime12 = (await user.see('.bubble .time-inner', 'M')).textContent;
  expect(bubbleTime12).toMatch(/AM|PM/i);

  (await user.see('[data-testid="general-time-h23"] input')).click();
  await user.gone('.bubble .time-inner', 'M');
  const bubbleTime24 = (await user.see('.bubble .time-inner')).textContent;
  expect(bubbleTime24).not.toMatch(/AM|PM/i);

  await closeActiveLeftTab(user);
  await closeSettings(user);
});
