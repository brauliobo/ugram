import {chatWithBob} from '../chat';
import {openSettings} from '../settings/helpers';

it('uses an external browser except for a chosen domain, then clears the exceptions', async() => {
  const {server, user} = await chatWithBob();
  await openSettings(user);
  await user.click('[data-testid="settings-row-data"]');
  await server.request('account.getWebBrowserSettings');
  await user.click('[data-testid="browser-use"]');
  expect((await server.request('account.updateWebBrowserSettings')).params.pFlags.open_external_browser).toBe(true);
  await user.see('[data-testid="browser-use"][aria-checked="false"]');
  await user.type('[data-testid="browser-domain"]', 'example.com');
  await user.click('[data-testid="browser-add"]');
  const {params} = await server.request('account.toggleWebBrowserSettingsException');
  expect(params.open_external_browser).toBe(false);
  expect(params.url).toBe('https://example.com');
  await user.see('[data-testid="browser-settings"]', 'example.com');
  await user.click('[data-testid="browser-clear"]');
  await user.click('.popup-confirmation .popup-button', 'Delete');
  await server.request('account.deleteWebBrowserSettingsExceptions');
  await user.see('[data-testid="browser-settings"]', 'No exceptions');
});
