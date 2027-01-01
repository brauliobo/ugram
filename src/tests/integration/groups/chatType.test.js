import {aliceWithContacts, closeSidebarTab, openDialog, openEditModal, SHARED_MEDIA_TAB} from './setup';

it('manages channel visibility, username checks, collectibles, join requests and no-forwards', async() => {
  const {server, user, news} =
    await aliceWithContacts((world, {alice}) => {
      world.addChannel({title: 'Other channel', creator: alice, username: 'taken_ch'});
      const news = world.addChannel({title: 'Daily news', creator: alice});
      news.usernames = [
        {username: 'frag_one', editable: false, active: false},
        {username: 'frag_two', editable: false, active: true}
      ];
      return {news};
    });

  await openDialog(user, 'Daily news');
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-type"]');
  await user.see('[data-testid="chat-type-tab"][data-ready="true"]');

  // Toggle collectible username (off -> on via confirm) & reorder active usernames
  await user.click('[data-testid="chat-type-collectible-frag_one"]');
  await user.see('.popup-peer');
  await user.click('.popup-peer button', 'Show');
  await user.gone('.popup-peer');
  const toggleUsernameReq = await server.request(
    'channels.toggleUsername',
    (params) => params.channel.channel_id === news.id && params.username === 'frag_one'
  );
  expect(toggleUsernameReq.params.active).toBe(true);

  await user.click('[data-testid="chat-type-collectible-down-frag_one"]');
  const reorderReq = await server.request('channels.reorderUsernames', (params) => params.channel.channel_id === news.id);
  expect(reorderReq.params.order).toEqual(['frag_two', 'frag_one']);

  // Live username checks (invalid -> taken -> available), apply updateUsername
  await user.click('[data-testid="chat-type-public"]');
  await user.type('[data-testid="chat-type-username"]', 'bad');
  await user.see('[data-testid="chat-type-username-status"]', 'invalid');
  await user.see('[data-testid="chat-type-apply"].hide');

  await user.type('[data-testid="chat-type-username"]', 'taken_ch');
  await server.request('channels.checkUsername', (params) => params.username === 'taken_ch');
  await user.see('[data-testid="chat-type-username-status"]', 'taken');

  await user.type('[data-testid="chat-type-username"]', 'daily_news_ok');
  await server.request('channels.checkUsername', (params) => params.username === 'daily_news_ok');
  await user.see('[data-testid="chat-type-username-status"]', 'available');

  // Immediate no-forwards + queued join-request + username apply
  await user.click('[data-testid="chat-type-no-forwards"]');
  const nfReq = await server.request('messages.toggleNoForwards', (params) => params.peer.channel_id === news.id);
  expect(nfReq.params.enabled).toBe(true);

  await user.click('[data-testid="chat-type-join-request"]');
  await user.click('[data-testid="chat-type-apply"]:not(.hide)');
  await user.gone('[data-testid="chat-type-tab"]');

  const updReq = await server.request('channels.updateUsername', (params) => params.channel.channel_id === news.id);
  expect(updReq.params.username).toBe('daily_news_ok');
  const jrReq = await server.request('channels.toggleJoinRequest', (params) => params.channel.channel_id === news.id);
  expect(jrReq.params.enabled).toBe(true);

  // Switch back to Private -> confirms and calls deactivateAllUsernames
  await closeSidebarTab(user, SHARED_MEDIA_TAB);
  await user.gone('body.is-right-column-shown');
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-type"]');
  await user.see('[data-testid="chat-type-tab"][data-ready="true"]');
  await user.click('[data-testid="chat-type-private"]');
  await user.click('[data-testid="chat-type-apply"]:not(.hide)');
  await user.see('.popup-peer');
  await user.click('.popup-peer button', 'OK');
  await user.gone('.popup-peer');
  await user.gone('[data-testid="chat-type-tab"]');
  await server.request('channels.deactivateAllUsernames', (params) => params.channel.channel_id === news.id);
  await closeSidebarTab(user, SHARED_MEDIA_TAB);
  await user.gone('body.is-right-column-shown');
});
