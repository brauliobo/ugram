import {aliceWithContacts, openDialog} from './setup';
import {all, until} from '../user';
import {enableReactions, emojiReaction, reactToMessage, setChatReactions} from '../../telegramApi/world/reactions';

it('moderates megagroup messages and participant reactions with report, bulk delete and restrict actions', async() => {
  const {server, world, user, bob, carol, hall, available} = await aliceWithContacts((world, {alice, bob, carol}) => {
    const {available} = enableReactions(world, {
      reactions: [
        {emoticon: '👍', title: 'Like'},
        {emoticon: '🔥', title: 'Fire'}
      ],
      top: ['👍', '🔥']
    });
    const hall = world.addSupergroup({
      title: 'Community Hall',
      creator: alice,
      members: [bob, carol],
      username: 'comm_hall'
    });
    setChatReactions(hall, {
      availableReactions: {_: 'chatReactionsAll', pFlags: {}},
      reactionsLimit: 3
    });

    const welcomeMsg = world.send(alice.id, hall.peer, {text: 'Welcome post'}).message;
    world.send(bob.id, hall.peer, {text: 'Spam msg 1'});
    world.send(bob.id, hall.peer, {text: 'Spam msg 2'});
    world.send(bob.id, hall.peer, {text: 'Spam msg 3'});
    const carolMsg = world.send(carol.id, hall.peer, {text: 'Helpful note'}).message;

    reactToMessage(world, bob.id, hall.peer, welcomeMsg.id, [emojiReaction('🔥')]);
    reactToMessage(world, carol.id, hall.peer, welcomeMsg.id, [emojiReaction('👍')]);
    reactToMessage(world, carol.id, hall.peer, carolMsg.id, [emojiReaction('👍')]);

    return {hall, available};
  });

  const docIdOf = (emoticon) => String(available.find((item) => item.reaction === emoticon).static_icon.id);
  const reactionPill = (text, emoticon) => all('.bubble', text)
  .flatMap((bubble) => [...bubble.querySelectorAll('reaction-element')])
  .find((pill) => pill.querySelector('.media-sticker-wrapper')?.dataset.docId === docIdOf(emoticon));

  await openDialog(user, 'Community Hall');

  await user.contextMenu('.bubble .translatable-message', 'Spam msg 1');
  await user.click('#bubble-contextmenu .btn-menu-item', 'Delete');
  await user.see('[data-testid="delete-megagroup-messages-content"]');
  await user.click('[data-testid="delete-megagroup-messages-content"] .row', 'Report spam');
  await user.click('[data-testid="delete-megagroup-messages-content"] input[id^="input-delete-fields-delete-"]');
  await user.click('[data-testid="delete-megagroup-messages-content"] .row', 'Ban Bob');
  await user.click('[data-testid="delete-megagroup-toggle-restrict"]');
  await user.see('[data-testid="delete-megagroup-messages-content"]', 'Restrict Bob');
  await user.click('[data-testid="delete-megagroup-messages-content"] .row', 'Send Messages');
  await user.click('.popup-delete-megagroup-messages button.danger', 'Proceed');
  await user.gone('.popup-delete-megagroup-messages');

  await server.request('channels.reportSpam', (params) => params.channel.channel_id === hall.id && params.participant.user_id === bob.id);
  await server.request('channels.deleteParticipantHistory', (params) => params.channel.channel_id === hall.id && params.participant.user_id === bob.id);
  await server.request('channels.deleteMessages', (params) => params.channel.channel_id === hall.id);
  const restrictReq = await server.request('channels.editBanned', (params) => params.channel.channel_id === hall.id && params.participant.user_id === bob.id);
  expect(restrictReq.params.banned_rights.pFlags?.view_messages).toBeFalsy();
  expect(restrictReq.params.banned_rights.pFlags?.send_plain).toBe(true);
  await user.see('.bubble.is-ugram-deleted', 'Spam msg 1');
  await user.see('.bubble.is-ugram-deleted', 'Spam msg 2');
  await user.see('.bubble.is-ugram-deleted', 'Spam msg 3');
  const pages = server.requestsOf('channels.deleteParticipantHistory');
  expect(pages.length).toBeGreaterThan(1);
  for(const {params} of pages) {
    expect(params).toMatchObject({channel: {channel_id: hall.id}, participant: {user_id: bob.id}});
  }
  expect(hall.messages.some((message) => message.fromId === bob.id)).toBe(false);
  expect(hall.messages.some((message) => message.fromId === carol.id)).toBe(true);

  const moderateReaction = async(text) => {
    const pill = await until(server, `👍 reaction on ${text}`, () => reactionPill(text, '👍'));
    pill.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, button: 2}));
    await user.click('.reaction-context-menu.active .reaction-context-menu-delete');
    await user.see('.popup-delete-megagroup-messages', 'Delete Reaction');
  };
  await moderateReaction('Welcome post');
  await user.click('.popup-delete-megagroup-messages button.danger', 'Proceed');
  await user.gone('.popup-delete-megagroup-messages');
  await server.request(
    'messages.deleteParticipantReaction',
    (params) => params.peer.channel_id === hall.id && params.participant.user_id === carol.id
  );
  await until(server, '👍 removed from Welcome post', () => !reactionPill('Welcome post', '👍'));
  expect(reactionPill('Welcome post', '🔥')).toBeTruthy();

  await moderateReaction('Helpful note');
  await user.click('[data-testid="delete-megagroup-messages-content"] .row', 'Ban Carol');
  await user.click('[data-testid="delete-megagroup-messages-content"] .row', 'Report spam');
  await user.click('[data-testid="delete-megagroup-messages-content"] input[id^="input-delete-fields-deleteReactions-"]');
  await user.see('.popup-delete-megagroup-messages .popup-title', 'Delete all reactions');
  await user.click('.popup-delete-megagroup-messages button.danger', 'Proceed');
  await user.gone('.popup-delete-megagroup-messages');

  await server.request('messages.reportReaction', (params) => params.peer.channel_id === hall.id && params.reaction_peer.user_id === carol.id);
  await server.request('messages.deleteParticipantReactions', (params) => params.peer.channel_id === hall.id && params.participant.user_id === carol.id);
  await server.request('messages.getMessagesReactions', (params) => params.peer.channel_id === hall.id);
  await until(server, '👍 removed from Helpful note', () => !reactionPill('Helpful note', '👍'));
  const ban = await server.request('channels.editBanned', (params) => params.participant.user_id === carol.id);
  expect(ban.params.banned_rights.pFlags.view_messages).toBe(true);
  expect(world.reportedReactions).toHaveLength(1);
});
