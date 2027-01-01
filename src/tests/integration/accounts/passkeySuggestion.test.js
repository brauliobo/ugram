import {installWebAuthn} from '../../fakes/webAuthn';

installWebAuthn();

const {chatWithBob} = await import('../chat');

it('opens passkey setup from the sidebar and dismisses the suggestion', async() => {
  const {server, user} = await chatWithBob((world) => {
    world.promoSuggestions = ['SETUP_PASSKEY'];
  });
  const banner = '[data-testid=pending-suggestion]';
  await user.see(banner, 'Create Passkey');
  await user.click(banner);
  await user.click('[data-testid=passkey-feature-cancel]');
  await user.gone('[data-testid=passkey-feature-popup]');
  await user.click('.sidebar-suggestion__close');
  await server.request('help.dismissSuggestion', ({suggestion}) => suggestion === 'SETUP_PASSKEY');
  await user.gone(banner);
});
