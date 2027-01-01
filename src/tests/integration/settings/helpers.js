export async function openSettings(user) {
  await user.click('#column-left .sidebar-tools-button');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.see('[data-testid="settings-overview"]');
}

export async function closeSettings(user) {
  await user.click('#column-left .settings-container .sidebar-close-button');
  await user.gone('#column-left .settings-container.active');
}

export async function chooseSelectOption(user, selectTestId, value) {
  await user.click(`[data-testid="${selectTestId}"]`);
  await user.click(`.standard-select-menu .standard-select-option[data-value="${value}"]`);
}

export async function expectErrorToast(user) {
  await user.see('.toast');
  window.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, cancelable: true, key: 'Escape', code: 'Escape'}));
  await user.gone('.toast');
}
