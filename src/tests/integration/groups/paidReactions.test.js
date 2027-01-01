import {aliceWithContacts, openDialog, openEditModal} from './setup';
import {enableReactions, setChatReactions} from '../../telegramApi/world/reactions';

it('allows paid reactions with a per-post limit on a channel', async() => {
  const {server, user, news} = await aliceWithContacts((world, {alice}) => {
    enableReactions(world, {reactions: [{emoticon: '👍', title: 'Like'}]});
    const news = world.addChannel({title: 'Daily news', creator: alice});
    setChatReactions(news, {availableReactions: {_: 'chatReactionsNone'}});
    return {news};
  });
  await openDialog(user, 'Daily news');
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-reactions"]');
  await user.click('[data-testid="chat-reactions-enabled-switch"]');
  await user.type('[data-testid="chat-reactions-limit"]', '3');
  await user.see('[data-testid="chat-reactions-limit-value"]', '3');
  await user.click('[data-testid="chat-reactions-paid"]');
  await user.click('[data-testid="chat-reactions-save"]:not(.hide)');
  await user.see('[data-testid="chat-reactions-save"].hide');
  expect(server.requestsOf('messages.setChatAvailableReactions').at(-1).params).toMatchObject({
    peer: {channel_id: news.id},
    available_reactions: {_: 'chatReactionsSome', reactions: [{_: 'reactionEmoji', emoticon: '👍'}]},
    reactions_limit: 3,
    paid_enabled: true
  });
});
