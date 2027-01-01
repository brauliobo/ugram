import {chatWithBob, openChat, peerUser} from '../chat';
import {resize} from '../../fakes/resizeObserver';
import {addAiTone, extrasFor, savedTonesFor} from '../../telegramApi/world/extras';

const compose = 'messages.composeMessageWithAI';
const input = '.chat.active .input-message-input[data-peer-id]';
const editor = '.chat.active [data-testid="chat-composer-ai-editor"]';
const source = 'hola como estas';
const corrected = 'Hola, ¿cómo estás?';
const translated = 'Hello, how are you?';

it('saves a style, rewrites a draft, applies proofreading and sends its translation', async() => {
  const {server, user, alice} = await chatWithBob((world, alice, bob) => {
    world.appConfig = {aicompose_tone_saved_limit_default: 1};
    const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
    carol.sendPaidMessagesStars = 5;
    world.send(carol.id, peerUser(alice), {text: 'Hello from Carol'});
    const tone = addAiTone(world, {before: source, after: 'Hola, ¿cómo está usted?'});
    const text = 'https://t.me/addstyle/formal';
    world.send(bob.id, peerUser(alice), {text, entities: [{_: 'messageEntityUrl', offset: 0, length: text.length}]});
    extrasFor(world).compositions.push(
      {source, tone: tone.id, result: tone.example_english.to.text},
      {source, proofread: true, result: corrected, diff: 'hola Hola, ¿cómo estás?',
        diffEntities: [{_: 'messageEntityStrike', offset: 0, length: 4}]},
      {source: corrected, language: 'en', result: translated, entities: [{_: 'messageEntityBold', offset: 0, length: 5}]}
    );
  });
  await openChat(user, 'Bob');
  await user.click('.bubble .translatable-message a', 'formal');
  await user.click('[data-testid="view-tone-submit"]', 'Save Style');
  await user.gone('[data-testid="view-tone-popup-layout"]');
  expect(savedTonesFor(server.world, alice.id).has('1001')).toBe(true);

  await user.see('.toast.is-visible', 'Style was added');
  await user.click('body');
  await user.gone('.toast.is-visible');
  const draft = await user.type(input, source);
  const container = draft.closest('.input-message-container');
  resize(container, 320, 71);
  await user.gone(editor);
  resize(container, 320, 72);
  await user.click(editor);
  await user.see('[data-testid="ai-editor-popup-layout"]');
  await user.see('[data-testid="ai-editor-tone-1001"]', 'Formal');
  await user.gone('[data-testid="ai-editor-create-tone"]');
  server.failNext(compose, 'AICOMPOSE_FLOOD_PREMIUM');
  await user.click('[data-testid="ai-editor-tone-1001"]');
  await user.see('.ai-editor-result', 'Subscribe to Telegram Premium');
  await user.click('[data-testid="ai-editor-compose-retry"]');
  await user.see('.ai-editor-result', 'Hola, ¿cómo está usted?');
  expect(server.requestsOf(compose)).toHaveLength(2);
  await user.click('[data-testid="ai-editor-tab-fix"]');
  await user.see('.ai-editor-result', 'hola Hola, ¿cómo estás?');
  expect(draft.textContent).toBe(source);
  await user.click('[data-testid="ai-editor-apply"]');
  await user.gone('[data-testid="ai-editor-popup-layout"]');
  expect(draft.textContent).toBe(corrected);
  expect(server.requestsOf('messages.sendMessage')).toHaveLength(0);

  await user.click(editor);
  await user.click('[data-testid="ai-editor-tab-translate"]');
  await user.see('.ai-editor-result-title', 'To English');
  await user.see('.ai-editor-result', translated);
  await user.click('[data-testid="ai-editor-send"]');
  await user.see('.bubble.is-out.is-sent .translatable-message', translated);
  const sent = await server.request('messages.sendMessage');
  expect(sent.params.message).toBe(translated);
  expect(sent.params.entities).toEqual([{_: 'messageEntityBold', offset: 0, length: 5}]);
  expect(draft.textContent).toBe('');
  await user.gone('[data-testid="ai-editor-popup-layout"]');

  await openChat(user, 'Carol');
  await user.see('.chat.active .input-field-placeholder', '5');
  const paidDraft = await user.type(input, source);
  resize(paidDraft.closest('.input-message-container'), 320, 90);
  await user.click(editor);
  await user.click('[data-testid="ai-editor-tab-fix"]');
  await user.see('.ai-editor-result', 'hola Hola, ¿cómo estás?');
  expect(document.querySelector('[data-testid="ai-editor-send"]')).toBeNull();
  await user.click('[data-testid="ai-editor-apply"]');
  await user.see(input, corrected);
  expect(server.requestsOf('messages.sendMessage')).toHaveLength(1);
});
