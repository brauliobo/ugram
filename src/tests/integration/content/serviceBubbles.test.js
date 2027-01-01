import {boot} from '../app';
import {openChat} from '../chat';
import {all, until} from '../user';
import {TelegramServer} from '../../telegramApi/server';
import {peerUser} from '../../telegramApi/world/entities';
import {setUserNoForwards} from '../../telegramApi/world/groups';

it('renders group service cards, forwards, stake dice, and triggers interactive card actions', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const bot = world.addUser({firstName: 'HelperBot', username: 'helper_bot', bot: true});

  const basicGroup = world.addGroup({title: 'Legacy Club', creator: alice, members: [bob]});
  world.send(bob.id, basicGroup.peer, {text: 'Legacy post'});
  const group = world.addSupergroup({title: 'Squad Room', creator: alice, members: [bob, bot]});
  const channel = world.addChannel({title: 'Daily Channel', creator: bob, members: [alice]});
  const community = world.addCommunity({
    title: 'Creators Hub',
    creator: alice,
    linkedPeers: [{_: 'communityPeer', pFlags: {}, visible: true, peer: group.peer}]
  });
  community.collapsedInDialogs = false;
  const formerCommunity = world.addCommunity({title: 'Former Hub', creator: bob});
  formerCommunity.forbidden = true;

  // Service messages that should be skipped vs rendered
  world.send(alice.id, group.peer, {action: {_: 'messageActionHistoryClear'}});
  world.send(bob.id, group.peer, {action: {_: 'messageActionChatJoinedByLink', inviter_id: alice.id}});

  const topicPost = world.send(bob.id, group.peer, {text: 'Important pinned notice'}).message;
  world.send(bob.id, group.peer, {action: {_: 'messageActionPinMessage'}, replyTo: topicPost.id});

  const groupPhoto = world.files.media.registerPhoto({width: 256, height: 256, thumb: true, stripped: true});
  world.send(bob.id, group.peer, {action: {_: 'messageActionChatEditPhoto', photo: groupPhoto}});

  // Community added, removed (by self / other), bot added to community, and historical forbidden community
  world.send(alice.id, group.peer, {action: {_: 'messageActionChangeCommunity', community_id: community.id}});
  world.send(bob.id, group.peer, {action: {_: 'messageActionChangeCommunity', community_id: formerCommunity.id}});

  // Forwards from a hidden user and from a channel
  world.send(bob.id, group.peer, {
    text: 'Hidden user forward',
    fwdFrom: {_: 'messageFwdHeader', pFlags: {}, date: world.now, from_name: 'Hidden Alice'}
  });
  world.send(bob.id, group.peer, {
    text: 'Channel post forward',
    fwdFrom: {_: 'messageFwdHeader', pFlags: {}, date: world.now, from_id: channel.peer, channel_post: 1, post_author: 'Editor'}
  });

  // Stake dice outcome card
  world.send(alice.id, group.peer, {
    media: {
      _: 'messageMediaDice',
      pFlags: {},
      value: 6,
      emoticon: '🎲',
      game_outcome: {
        _: 'messages.emojiGameOutcome',
        seed: new Uint8Array([1, 2, 3]),
        stake_ton_amount: '1000000000',
        ton_amount: '2500000000'
      }
    }
  });

  // Broadcast channel with a sponsored message and community link card
  world.send(bob.id, channel.peer, {action: {_: 'messageActionChangeCommunity', community_id: community.id}});
  world.send(bob.id, channel.peer, {text: 'Release notes post'});
  channel.sponsoredMessages = [{
    _: 'sponsoredMessage',
    pFlags: {recommended: true},
    random_id: new Uint8Array([9, 8, 7]),
    url: 'https://example.com/sponsor',
    title: 'Sponsor Title',
    message: 'Check sponsored showcase',
    button_text: 'Open Link'
  }];

  // PM with Bob: Premium gift card, Birthday suggestion card, and two No-Forwards requests (Accept + Reject)
  world.send(bob.id, peerUser(alice.id), {text: 'Check these requests'});
  world.send(bob.id, peerUser(alice.id), {
    action: {
      _: 'messageActionGiftPremium',
      pFlags: {},
      currency: 'USD',
      amount: '1199',
      days: 90,
      message: {_: 'textWithEntities', text: 'Happy upgrade!', entities: []}
    }
  });
  world.send(bob.id, peerUser(alice.id), {
    action: {
      _: 'messageActionSuggestBirthday',
      birthday: {_: 'birthday', pFlags: {}, day: 12, month: 2, year: 1995}
    }
  });
  setUserNoForwards(world, bob.id, alice.id, true);
  const nfAcceptReqMsg = world.send(bob.id, peerUser(alice.id), {
    action: {_: 'messageActionNoForwardsRequest', pFlags: {}, prev_value: true, new_value: false}
  }).message;
  const nfRejectReqMsg = world.send(bob.id, peerUser(alice.id), {
    action: {_: 'messageActionNoForwardsRequest', pFlags: {}, prev_value: true, new_value: false}
  }).message;

  const {user} = await boot({server, accounts: [alice]});

  // 0. Basic group skips outgoing messageActionChatCreate
  await openChat(user, 'Legacy Club');
  await user.gone('.chat.active .bubble.service', 'created the group');

  // 1. Group: skipped actions absent; join, pin, edit photo, community cards, forwards, stake dice present
  await openChat(user, 'Squad Room');
  await user.see('.chat.active .bubble.service', 'joined the group via invite link');
  await user.see('.chat.active .bubble.service', 'Important pinned notice');
  await user.gone('.chat.active .bubble.service', 'History was cleared');

  await user.see('.bubble.service', 'Creators Hub');
  await user.see('.bubble-community-changed button.bubble-service-button', 'View');
  await user.see('.bubble.service', 'Former Hub');
  await user.see('.forwarded-header', 'Hidden Alice');
  await user.see('.forwarded-header', 'Daily Channel');
  const diceService = await user.see('.bubble.has-fake-service .service-msg', '2.5');
  expect(diceService.closest('.bubble')?.dataset.dice).toBe('🎲');

  // Live updateNewChannelMessage service card when community is removed
  world.send(bob.id, group.peer, {action: {_: 'messageActionChangeCommunity'}});
  await user.see('.bubble.service', 'removed this group from a community');

  // Clicking View on community card opens the Community Forum
  await user.click('.bubble-community-changed button.bubble-service-button');
  await user.see('.community-forum-tab .community-forum-surface', 'Squad Room');
  await user.click('.community-forum-tab .sidebar-close-button');
  await user.gone('.community-forum-tab');

  // 2. Broadcast channel sponsored message + community service text
  await openChat(user, 'Daily Channel');
  await user.see('.chat.active .bubble.service', 'The channel was added to');
  await user.see('.chat.active .bubble.is-sponsored', 'Sponsor Title');

  // 3. PM with Bob: Premium gift card, Birthday suggestion card, No-Forwards request buttons
  await openChat(user, 'Bob');
  await user.see('.chat.active .bubble.service', 'Happy upgrade!');
  await user.click('.chat.active .bubble.service button.bubble-service-button', 'View');
  await user.see('.popup-premium');
  await user.click('.popup-premium .popup-close');
  await user.gone('.popup-premium');

  await user.see('.chat.active .bubble.service', '1995');
  const bdayBtn = await until(server, 'birthday View button', () => all('.chat.active .bubble.service button.bubble-service-button', 'View').find((btn) => btn.closest('.bubble')?.textContent.includes('1995')));
  bdayBtn.click();
  await user.see('[data-testid="birthday-popup-content"]');
  await user.click('[data-testid="birthday-popup-content"] .birthday-close');
  await user.gone('[data-testid="birthday-popup-content"]');

  // Accept the first no-forwards request (enables sharing -> enabled: false)
  await user.see(`.chat.active .bubble[data-mid="${nfAcceptReqMsg.id}"] .empty-bubble-placeholder-list-item`);
  expect(all(`.chat.active .bubble[data-mid="${nfAcceptReqMsg.id}"] .empty-bubble-placeholder-list-item`)).toHaveLength(3);
  const acceptBtn = until(server, 'accept sharing button', () => all(`.chat.active .bubble[data-mid="${nfAcceptReqMsg.id}"] button.reply-markup-button`)[1]);
  (await acceptBtn).click();
  const acceptRpc = await server.request('messages.toggleNoForwards', (params) => params.request_msg_id === nfAcceptReqMsg.id);
  expect(acceptRpc.params.enabled).toBe(false);
  await user.see('.chat.active .bubble.service', 'You enabled sharing in this chat');
  await user.gone(`.chat.active .bubble[data-mid="${nfAcceptReqMsg.id}"] .reply-markup`);

  // Reject the second no-forwards request (disables sharing again -> enabled: true)
  const rejectBtn = until(server, 'reject sharing button', () => all(`.chat.active .bubble[data-mid="${nfRejectReqMsg.id}"] button.reply-markup-button`)[0]);
  (await rejectBtn).click();
  const rejectRpc = await server.request('messages.toggleNoForwards', (params) => params.request_msg_id === nfRejectReqMsg.id);
  expect(rejectRpc.params.enabled).toBe(true);
  await user.see('.chat.active .bubble.service', 'You disabled sharing in this chat');
  await user.gone(`.chat.active .bubble[data-mid="${nfRejectReqMsg.id}"] .reply-markup`);

  // Return to group and click inline service photo to open MediaViewer
  await openChat(user, 'Squad Room');
  await user.click('.chat.active .bubble-service-media-avatar-container');
  await user.see('.media-viewer-whole');
  await server.request('messages.search', (params) => params.filter?._ === 'inputMessagesFilterChatPhotos');
});
