import {chatWithBob} from '../chat';
import {chooseSelectOption, openSettings} from '../settings/helpers';
import {settingsState} from '../../telegramApi/world/settings';

it('uses the account low preset, edits it and saves it without changing other presets', async() => {
  const {server, user} = await chatWithBob((world, alice) => {
    settingsState(world, alice.id).autoDownloadSettings.low.pFlags.disabled = true;
  });
  await openSettings(user);
  await user.click('[data-testid="settings-row-data"]');
  await server.request('account.getAutoDownloadSettings');
  await user.see('[data-testid="download-preset"]', 'Photos');
  await chooseSelectOption(user, 'download-preset-select', 'low');
  await user.see('[data-testid="download-preset"]', 'Off');
  await user.click('[data-testid="download-preset-apply"]');
  await user.see('[data-testid="data-storage-files"][aria-disabled="true"]');
  await user.click('[data-testid="data-storage-auto-download-toggle"]');
  await user.see('[data-testid="data-storage-files"][aria-disabled="false"]');
  await user.click('[data-testid="download-preset-save"]');
  const {params} = await server.request('account.saveAutoDownloadSettings');
  expect(params.pFlags.low).toBe(true);
  expect(params.settings.pFlags?.disabled).toBeUndefined();
  await user.see('[data-testid="download-preset"]', 'Photos');
});
