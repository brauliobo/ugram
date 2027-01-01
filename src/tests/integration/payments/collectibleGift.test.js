import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {giftsWorld} from '../../telegramApi/world/gifts';

it('shows a received collectible and its linked preview in chat', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob'});
  const {gift} = giftsWorld(world).addUniqueGift(peerUser(alice), {fromPeer: peerUser(bob), num: 42});
  world.send(bob.id, peerUser(alice), {
    action: {_: 'messageActionStarGiftUnique', pFlags: {saved: true}, gift}
  });
  const url = 'https://t.me/nft/GoldenStar-42';
  world.send(bob.id, peerUser(alice), {
    text: url,
    entities: [{_: 'messageEntityUrl', offset: 0, length: url.length}],
    media: {
      _: 'messageMediaWebPage',
      pFlags: {},
      webpage: {
        _: 'webPage', pFlags: {}, id: '42', url, display_url: url, hash: 1,
        title: 'Golden Star #42',
        attributes: [{_: 'webPageAttributeUniqueStarGift', gift}]
      }
    }
  });

  const {user} = await boot({server, accounts: [alice]});
  await user.click('.chatlist-chat', 'Bob');
  await user.see('.bubble-star-gift-container', 'Golden Star #42');
  await user.see('.bubble-star-gift-container', 'Sapphire');
  await user.see('.bubble.gift [style*="--stargift-backdrop-center-color"]');
  expect(server.requestsOf('payments.getUniqueStarGift')).toHaveLength(0);
});
