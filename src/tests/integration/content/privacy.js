import {closeActiveLeftTab, closeSettings, openSettings} from '../settings/helpers';

export async function openPrivacy(user) {
  await openSettings(user);
  await user.click('[data-testid="settings-row-privacy"]');
  await user.see('[data-testid="privacy-and-security-settings"][aria-busy="false"]');
}

export async function closePrivacy(user) {
  await closeActiveLeftTab(user);
  await user.gone('[data-testid="privacy-and-security-settings"]');
  await closeSettings(user);
}
