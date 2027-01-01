import {chatWithBob, openChat} from '../chat';

it('opens a user profile photo viewer and pages through multiple profile photos', async() => {
  const {server, user, bob} = await chatWithBob();
  server.world.files.media.setUserPhoto(bob, {width: 160, height: 160});
  const second = server.world.files.media.setUserPhoto(bob, {width: 200, height: 200});
  server.world.files.media.setUserPhoto(bob, {width: 240, height: 240});

  await openChat(user, 'Bob');
  await user.click('.topbar .person');
  await user.click('[data-testid="peer-profile"] .profile-avatar-button');

  await user.see('[data-testid="profile-avatar-viewer"]');
  await user.see('[data-testid="profile-avatar-viewer"]', '1 of 3');
  const firstImg = await user.see('[data-testid="profile-avatar-viewer"] img');
  const firstSrc = firstImg.getAttribute('src');
  expect(firstSrc).toBeTruthy();

  await user.click('[data-testid="profile-detail-viewer-next"]');
  await user.see('[data-testid="profile-avatar-viewer"]', '2 of 3');
  const secondImg = await user.see('[data-testid="profile-avatar-viewer"] img');
  expect(secondImg.getAttribute('src')).toBeTruthy();
  expect(secondImg.getAttribute('src')).not.toBe(firstSrc);

  expect(server.requestsOf('photos.getUserPhotos').length).toBeGreaterThanOrEqual(1);
  await user.click('[data-testid="profile-detail-viewer-report"]');
  await user.click('.popup-report-ad-option-row', 'Other');
  await user.type('[data-testid="report-ad-comment-input"]', 'Example description');
  await user.click('[data-testid="report-ad-send-button"]');
  await user.gone('[data-testid="report-ad-popup-content"]');
  const {params} = await server.request('account.reportProfilePhoto');
  expect(String(params.photo_id.id)).toBe(String(second.id));
  expect(params).toMatchObject({
    peer: {user_id: bob.id}, reason: {_: 'inputReportReasonOther'}, message: 'Example description'
  });
});
