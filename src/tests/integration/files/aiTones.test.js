import {chatWithBob, openChat} from '../chat';
import {addAiTone, savedTonesFor} from '../../telegramApi/world/others';

it('saves a shared AI writing tone from its link preview and removes a saved tone', async() => {
  const {server, user, alice, bob} = await chatWithBob((world, alice, bob) => {
    addAiTone(world, {
      id: 1001,
      slug: 'formal',
      title: 'Formal',
      before: 'hey u free?',
      after: 'Hello, are you available?'
    });
    addAiTone(world, {
      id: 1002,
      slug: 'casual',
      title: 'Casual',
      before: 'Greetings.',
      after: 'Hey!'
    });
    savedTonesFor(world, alice.id).add('1002');
    const text = 'Try https://t.me/addstyle/formal and https://t.me/addstyle/casual';
    const secondOffset = text.indexOf('https://t.me/addstyle/casual');
    world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {
      text,
      entities: [
        {_: 'messageEntityUrl', offset: 4, length: 'https://t.me/addstyle/formal'.length},
        {_: 'messageEntityUrl', offset: secondOffset, length: 'https://t.me/addstyle/casual'.length}
      ]
    });
  });

  await openChat(user, 'Bob');
  const links = await user.see('.bubble .translatable-message a');
  if(globalThis.jsdom?.window && window.addstyle) {
    globalThis.jsdom.window.addstyle = window.addstyle;
  }
  expect(links).toBeTruthy();

  const casualLink = await user.see('.bubble .translatable-message a', 'casual');
  window.addstyle(casualLink);
  await user.see('[data-testid="view-tone-popup-layout"]', 'Casual');
  await user.click('[data-testid="view-tone-submit"]', 'Remove Style');
  await user.gone('[data-testid="view-tone-popup-layout"]');

  const reqs = server.requestsOf('aicompose.saveTone');
  expect(reqs).toHaveLength(1);
  expect(reqs[0].params.unsave).toBe(true);
  expect(savedTonesFor(server.world, alice.id).has('1002')).toBe(false);
});
