import {expect, test} from '../telegram';
import {setDeepLinkInfo} from '../../../src/tests/telegramApi/world/shell';

test('explains unknown commands without sharing parameters and previews a language before applying it', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  world.languages = [{
    _: 'langPackLanguage', pFlags: {official: true}, name: 'German', native_name: 'Deutsch',
    lang_code: 'de', plural_code: 'de', strings_count: 100, translated_count: 100,
    translations_url: 'https://example.com/de'
  }];
  setDeepLinkInfo(world, 'examplecommand', {message: 'This command opens a map.', updateApp: true});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const text = 'https://t.me/setlanguage/de';
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text, entities: [{_: 'messageEntityUrl', offset: 0, length: text.length}]});
  await boot([alice]);
  const open = (url) => page.goto(page.url().split('#')[0] + '#?tgaddr=' + encodeURIComponent(url));
  await open('tg://examplecommand?value=private');
  const popup = page.locator('.popup-confirmation');
  await expect(popup).toContainText('This command opens a map.');
  expect((await telegram.request('help.getDeepLinkInfo')).params.path).toBe('examplecommand');
  await popup.getByText('OK').click();
  await expect(popup).toHaveCount(0);
  await page.locator('.chatlist-chat').filter({hasText: 'Bob'}).click();
  await page.locator('.chat.active .bubble a').filter({hasText: text}).click();
  await expect(popup).toContainText('Deutsch');
  expect((await telegram.request('langpack.getLanguage')).params.lang_code).toBe('de');
  await popup.getByText('Apply').click();
  await telegram.request('langpack.getLangPack', ({lang_code}) => lang_code === 'de');
});
