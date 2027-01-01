import {chatWithBob, openChat} from '../chat';
import {openProfile} from '../groups/setup';

it('reports a user with a spam reason and a comment', async() => {
  const {user, server, bob} = await chatWithBob();
  await openChat(user, 'Bob');
  await openProfile(user);
  await user.click('[data-profile-action="more"]');
  await user.click('.profile-more-menu button', 'Report');
  await user.click('.popup-report-ad-option-row', 'Spam');
  await user.type('[data-testid="report-ad-comment-input"]', 'Example description');
  await user.click('[data-testid="report-ad-send-button"]');
  await user.gone('[data-testid="report-ad-popup-content"]');
  expect((await server.request('account.reportPeer')).params).toMatchObject({
    peer: {user_id: bob.id}, reason: {_: 'inputReportReasonSpam'}, message: 'Example description'
  });
});
