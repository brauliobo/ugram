import {aliceWithContacts, openDialog, openEditModal} from './setup';

it('makes history visible when linking a discussion and unlinks it again', async() => {
  const {server, user, news, hall} = await aliceWithContacts((world, {alice, bob}) => {
    const news = world.addChannel({title: 'Daily news', creator: alice});
    const hall = world.addSupergroup({title: 'Town hall', creator: alice, members: [bob]});
    hall.hiddenPrehistory = true;
    return {news, hall};
  });
  await openDialog(user, 'Daily news');
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-discussion"]');
  await user.click(`[data-testid="chat-discussion-row-${hall.id}"]`, 'Town hall');
  await user.see('.popup-confirmation', 'Visible');
  await user.click('.popup-confirmation button', 'Link Group');
  await user.see('[data-testid="chat-discussion-unlink"]');
  expect(server.requestsOf('channels.togglePreHistoryHidden')[0].params.enabled).toBe(false);
  expect(server.requestsOf('channels.setDiscussionGroup')[0].params).toMatchObject({
    broadcast: {channel_id: news.id}, group: {channel_id: hall.id}
  });
  await user.click('[data-testid="chat-discussion-unlink"]');
  await user.click('.popup-confirmation button', 'Unlink');
  await user.see('[data-testid="chat-discussion-create-group"]');
  expect(server.requestsOf('channels.setDiscussionGroup')[1].params.group._).toBe('inputChannelEmpty');
});
