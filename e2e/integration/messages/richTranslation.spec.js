import {expect, test} from '../telegram';
import {peerUser} from '../../../src/tests/telegramApi/world/entities';

test('translates a rich paragraph from its message menu', async({page, telegram, boot}) => {
  const {world} = telegram;
  world.appConfig = {translations_manual_enabled: 'enabled', translations_auto_enabled: 'enabled'};
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001', premium: true});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const text = 'Nos encontramos mañana por la tarde en la biblioteca.';
  const en = 'We meet tomorrow afternoon at the library.';
  world.translations.set(text, {en});
  world.send(bob.id, peerUser(alice.id), {
    text,
    richMessage: {
      _: 'richMessage', pFlags: {}, photos: [], documents: [],
      blocks: [{_: 'pageBlockParagraph', text: {_: 'textPlain', text}}]
    }
  });
  const [original] = world.history(alice.id, peerUser(bob.id));
  await boot([alice]);
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  await page.locator('.chat.active .bubble .message', {hasText: text}).click({button: 'right'});
  await page.locator('.chat-contextmenu.active .btn-menu-item', {hasText: 'Translate'}).click();
  await expect(page.locator('.translate-popup')).toContainText(en);
  const {params} = await telegram.request('messages.translateRichMessage');
  expect(params).toMatchObject({peer: {user_id: bob.id}, id: [original.id], to_lang: 'en'});
});
