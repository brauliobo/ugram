import {aliceWithContacts, openDialog} from './setup';
import {peerUser} from '../../telegramApi/world/entities';

it('leaves a linked group as history arrives and loads its dice only when reopened', async() => {
  const {server, user, world, alice, bob, hall} = await aliceWithContacts((world, {alice, bob}) => {
    const hall = world.addSupergroup({title: 'Town hall', creator: bob, members: [alice], username: 'town_hall'});
    world.send(bob.id, hall.peer, {media: {_: 'messageMediaDice', pFlags: {}, value: 4, emoticon: '🎲'}});
    world.send(bob.id, hall.peer, {text: 'Your turn'});
    world.send(bob.id, peerUser(alice.id), {text: 'https://t.me/town_hall/2'});
    return {hall};
  });
  const history = server.hold('messages.getHistory', ({peer}) => peer.channel_id === hall.id);
  const diceLoads = () => server.requestsOf('messages.getStickerSet')
  .filter(({params}) => params.stickerset._ === 'inputStickerSetDice');

  await openDialog(user, 'Bob');
  await user.click('.chat.active .anchor-url', 't.me/town_hall/2');
  await history.next();
  await user.see('.chat.active .chat-info .peer-title', 'Town hall');
  hall.title = 'New town hall';
  history.release();
  await user.see('.chat.active .chat-info .peer-title', 'New town hall');
  world.send(bob.id, peerUser(alice.id), {text: 'Come back'});
  await user.see('.chatlist-chat', 'Come back');
  await openDialog(user, 'Bob');
  await user.gone('.chat .chat-info .peer-title', 'New town hall');
  await user.see('.chat.active .bubble', 'Come back');
  expect(diceLoads()).toHaveLength(0);

  await openDialog(user, 'New town hall');
  const dice = await user.see('.chat.active .bubble[data-dice]');
  expect(dice.dataset.dice).toBe('🎲');
  await server.request('messages.getStickerSet', ({stickerset}) => stickerset._ === 'inputStickerSetDice');
  expect(diceLoads()).toHaveLength(1);
});
