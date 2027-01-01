import {chatWithBob, openChat} from '../chat';
import {addAiTone, savedTonesFor} from '../../telegramApi/world/extras';

it('saves a shared AI writing tone from its link preview', async() => {
  const {server, user, alice, bob} = await chatWithBob((world, alice, bob) => {
    addAiTone(world, {
      id: 1001,
      slug: 'formal',
      title: 'Formal',
      before: 'hey u free?',
      after: 'Hello, are you available?'
    });
    const text = 'Try https://t.me/addstyle/formal';
    world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {
      text,
      entities: [{_: 'messageEntityUrl', offset: 4, length: text.length - 4}]
    });
  });

  await openChat(user, 'Bob');
  await user.see('.bubble .translatable-message a', 'formal');
  if(globalThis.jsdom?.window && window.addstyle) {
    globalThis.jsdom.window.addstyle = window.addstyle;
  }
  await user.click('.bubble .translatable-message a', 'formal');
  await user.see('[data-testid="view-tone-popup-layout"]', 'Formal');
  await user.see('[data-testid="view-tone-comparison"]', 'Hello, are you available?');
  await user.click('[data-testid="view-tone-submit"]', 'Save Style');
  await user.gone('[data-testid="view-tone-popup-layout"]');

  const reqs = server.requestsOf('aicompose.saveTone');
  expect(reqs).toHaveLength(1);
  expect(reqs[0].params.unsave).toBe(false);
  expect(savedTonesFor(server.world, alice.id).has('1001')).toBe(true);
});
