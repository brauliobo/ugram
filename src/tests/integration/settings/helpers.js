import {all} from '../user';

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

export async function dismissToast(user, text) {
  await user.see('.toast', text);
  window.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true, cancelable: true, key: 'Escape', code: 'Escape'}));
  await user.gone('.toast');
}

export async function expectErrorToast(user) {
  await dismissToast(user);
}

export async function closeActiveLeftTab(user) {
  await user.see('#column-left .sidebar-slider-item.active .sidebar-close-button');
  const closeBtn = all('#column-left .sidebar-slider-item.active .sidebar-close-button').at(-1);
  closeBtn.click();
}

export async function toggleCheckbox(user, selector, checked) {
  const input = await user.see(selector);
  if(input.checked !== checked) {
    input.click();
  }
  return input;
}

export function provideNextFile(file) {
  let done = false;
  const observer = new MutationObserver(() => {
    if(done) return;
    const input = document.querySelector('body > input[type="file"]');
    if(!input) return;
    done = true;
    observer.disconnect();
    Object.defineProperty(input, 'files', {configurable: true, value: [file]});
    queueMicrotask(() => input.dispatchEvent(new Event('change', {bubbles: true})));
  });
  observer.observe(document.body, {childList: true});
  return () => observer.disconnect();
}
