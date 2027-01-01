import {chatWithBob, openChat, peerUser} from '../chat';
import {addStory} from '../../telegramApi/world/extras';

it('opens a story viewer from a story link and fetches the story by id', async() => {
  const {server, user, bob} = await chatWithBob((world, alice, bob) => {
    bob.username = 'bob';
    addStory(world, bob.id, {id: 1, out: false, pinned: true, expireDate: world.now - 60, caption: 'Hello from story'});
    world.send(bob.id, peerUser(alice), {
      text: 'https://t.me/bob/s/1',
      entities: [{_: 'messageEntityUrl', offset: 0, length: 20}]
    });
  });

  await openChat(user, 'Bob');
  await user.see('.bubble a.anchor-url', 't.me/bob/s/1');
  if(globalThis.jsdom?.window && window.im) {
    globalThis.jsdom.window.im = window.im;
  }
  await user.click('.bubble a.anchor-url', 't.me/bob/s/1');

  await user.see('[data-testid="story-viewer"]');
  await user.see('[data-testid="story-viewer-caption"]', 'Hello from story');

  const fetched = server.requestsOf('stories.getStoriesByID');
  expect(fetched.some((req) => Number(req.params.peer.user_id) === bob.id && req.params.id.includes(1))).toBe(true);
});
