import {chatWithBob} from '../chat';

it('keeps updated terms open until the user confirms age and accepts the displayed version', async() => {
  const {server, user} = await chatWithBob((world, alice) => {
    world.account(alice.id).pendingTerms = {
      _: 'help.termsOfService', pFlags: {popup: true}, id: {_: 'dataJSON', data: '{"version":2}'},
      text: 'Updated conditions', entities: [], min_age_confirm: 18
    };
  });
  await user.see('.popup-account-terms', 'Updated conditions');
  await user.click('.popup-account-terms .popup-button', 'Decline');
  await user.click('.popup-confirmation .popup-button', 'Cancel');
  await user.gone('.popup-confirmation');
  await user.see('.popup-account-terms .popup-button[disabled]', 'I Agree');
  await user.click('.popup-account-terms input[type=checkbox]');
  await user.click('.popup-account-terms .popup-button:not([disabled])', 'I Agree');
  expect((await server.request('help.acceptTermsOfService')).params.id.data).toBe('{"version":2}');
  await user.gone('.popup-account-terms');
  expect(server.requestsOf('account.deleteAccount')).toHaveLength(0);
});
