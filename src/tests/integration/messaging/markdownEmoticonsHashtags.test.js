import {chatWithBob, openChat, peerUser} from '../chat';

function typeWithCaret(element, text) {
  element.focus();
  element.textContent = text;
  const node = element.firstChild;
  if(node) {
    const range = document.createRange();
    range.setStart(node, node.textContent.length);
    range.collapse(true);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
  element.dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'insertText', data: text.slice(-1)}));
}

it('replaces emoticons, suggests hashtags, sends markdown formatting through pending/sent/read, and marks refused sends as failed', async() => {
  const {server, user, alice, bob} = await chatWithBob((world, alice, bob) => {
    world.send(bob.id, peerUser(alice), {text: 'Notes #Fotoproteção and #Ablação'});
  });

  await openChat(user, 'Bob');

  const input = await user.see('.input-message-input[data-peer-id]');
  typeWithCaret(input, '**Bold** __Italic__ :) ');
  expect(input.textContent).toBe('**Bold** __Italic__ 😊 ');

  typeWithCaret(input, `${input.textContent}#f`);
  await user.see('.hashtag-autocomplete-row', '#Fotoproteção');
  await user.click('.hashtag-autocomplete-row', '#Fotoproteção');
  await user.gone('.hashtags-helper.is-visible');
  expect(input.textContent).toContain('#Fotoproteção');

  const hold = server.hold('messages.sendMessage');
  await user.click('.btn-send');

  const request = await hold.next();
  const sendingBubble = await user.see('.bubble.is-out.is-sending .translatable-message', '#Fotoproteção');
  expect(sendingBubble.textContent).toContain('Bold Italic');
  expect(sendingBubble.querySelector('img.emoji')?.getAttribute('alt')).toBe('😊');
  expect(request.params.message).toBe('Bold Italic 😊 #Fotoproteção');
  expect(request.params.entities.map((entity) => entity._)).toEqual([
    'messageEntityBold',
    'messageEntityItalic'
  ]);

  request.respond();
  hold.release();
  const sentBubble = await user.see('.bubble.is-out.is-sent .translatable-message', '#Fotoproteção');
  expect(sentBubble.querySelector('strong')?.textContent).toBe('Bold');
  expect(sentBubble.querySelector('em')?.textContent).toBe('Italic');
  expect(sentBubble.querySelector('img.emoji')?.getAttribute('alt')).toBe('😊');

  const bobCopy = server.world.history(bob.id, peerUser(alice))[0];
  server.device(bob).read(alice, bobCopy.id);
  await user.see('.bubble.is-out.is-read .translatable-message', '#Fotoproteção');

  server.failNext('messages.sendMessage', 'CHAT_WRITE_FORBIDDEN');
  typeWithCaret(input, 'Blocked send');
  await user.click('.btn-send');
  await user.see('.bubble.is-out.is-error .translatable-message', 'Blocked send');
});
