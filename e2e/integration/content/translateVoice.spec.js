import {expect, test} from '../telegram';
import {peerUser} from '../../../src/tests/telegramApi/world/entities';

test('translates a message into two languages, toggles chat translation and rates a voice transcript', async({page, telegram, boot}) => {
  const {world} = telegram;
  world.appConfig = {translations_manual_enabled: 'enabled', translations_auto_enabled: 'enabled'};
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001', premium: true});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const text = 'Nos encontramos mañana por la tarde en la biblioteca.';
  const en = 'We meet tomorrow afternoon at the library.';
  const de = 'Wir treffen uns morgen Nachmittag in der Bibliothek.';
  world.translations.set(text, {en, de});
  world.send(bob.id, peerUser(alice.id), {text});
  const voice = world.files.media.sendVoice(bob, alice);
  const transcript = 'Please bring the books.';
  world.transcripts.set(voice.message.media.document.id, transcript);
  const [audio, original] = world.history(alice.id, peerUser(bob.id));

  await boot([alice]);
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  const chat = page.locator('.chat.active');
  const message = chat.locator('.bubble .translatable-message');
  const menu = page.locator('.chat-contextmenu.active');
  await message.filter({hasText: text}).click({button: 'right'});
  const translate = menu.locator('.btn-menu-item', {hasText: 'Translate'});
  await expect(translate).toBeVisible();
  await translate.click();
  const popup = page.locator('.translate-popup');
  await expect(popup).toContainText(en);
  await popup.locator('.translate-language-button').click();
  await popup.getByRole('option', {name: 'German', exact: true}).click();
  await expect(popup).toContainText(de);
  for(const lang of ['en', 'de']) {
    const request = await telegram.request('messages.translateText', ({to_lang}) => to_lang === lang);
    expect(request.params).toMatchObject({peer: {user_id: bob.id}, id: [original.id]});
  }
  await popup.locator('.translate-ok').click();
  const toggle = chat.getByTestId('chat-translation-primary');
  await expect(toggle).toContainText('Translate to German');
  await toggle.click();
  await expect(message.filter({hasText: de})).toBeVisible();
  await expect(toggle).toContainText('Show Original');
  await toggle.click();
  await expect(message.filter({hasText: text})).toBeVisible();

  await chat.getByTestId('chat-translation-menu-button').click();
  await chat.getByTestId('chat-translation-do-not-translate').click();
  await expect(toggle).toBeHidden();

  const recording = chat.locator('audio-element.is-voice');
  const rate = menu.locator('.btn-menu-item', {hasText: 'Rate transcription'});
  const transcribe = recording.locator('.audio-to-text-button');
  const transcription = chat.locator('.audio-transcribed-text');
  async function checkNoRating() {
    await recording.click({button: 'right'});
    await expect(menu).toBeVisible();
    await expect(rate).toHaveCount(0);
  }

  await checkNoRating();
  await page.keyboard.press('Escape');
  await expect(transcribe).toBeVisible();
  await transcribe.click();
  await expect(transcription).toContainText(transcript);
  expect((await telegram.request('messages.transcribeAudio')).params).toMatchObject({peer: {user_id: bob.id}, msg_id: audio.id});
  await recording.click({button: 'right'});
  await expect(rate).toBeVisible();
  await rate.hover();
  const good = page.locator('.chat-contextmenu-submenu .btn-menu-item', {hasText: 'Good'});
  await expect(good).toBeVisible();
  await good.click();
  const feedback = page.locator('.toast.is-visible');
  await expect(feedback).toContainText('Thanks for your feedback');
  expect(audio.transcript.good).toBe(true);
  await expect(feedback).toBeHidden();
  await expect(page.locator('.chat-contextmenu')).toHaveCount(0);
  await transcribe.click();
  await expect(transcription).toBeHidden();
  await checkNoRating();
  expect(telegram.requestsOf('messages.rateTranscribedAudio')).toHaveLength(1);
});
