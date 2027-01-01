import {chatWithBob} from '../chat';

it('enables, verifies, changes and disables passcode lock and encrypts stored data via host.security', async() => {
  const {user} = await chatWithBob();
  const {default: host} = await import('@/host');

  await user.see('.chatlist-chat .dialog-subtitle', 'Hello Alice');
  expect(await host.security.isLocked()).toBe(false);

  await user.click('.sidebar-tools-button');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('[data-testid="settings-row-privacy"]');
  await user.click('[data-testid="privacy-row-passcode"]:not([aria-disabled="true"])');
  await user.see('.privacy-and-security-container:not(.active)');
  await user.click('[data-testid="passcode-lock-turn-on"]');

  await user.type('.tabs-tab.active:not(.from) [data-testid="passcode-enter-input"]', '1234');
  await user.click('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]');
  await user.see('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]', 'Set passcode');
  await user.type('.tabs-tab.active:not(.from) [data-testid="passcode-enter-input"]', '1234');
  await user.click('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]');

  await user.see('[data-testid="passcode-lock-enabled"]');
  expect(await host.security.verifyPasscode('1234')).toBe(true);
  expect(await host.security.verifyPasscode('9999')).toBe(false);
  expect(localStorage.getItem('user_auth')).toBeNull();
  const cipher = await new Promise((resolve, reject) => {
    const request = indexedDB.open('tweb-common');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const getRequest = db.transaction('localStorage__encrypted', 'readonly').objectStore('localStorage__encrypted').get('data');
      getRequest.onerror = () => reject(getRequest.error);
      getRequest.onsuccess = () => {
        db.close();
        resolve(getRequest.result);
      };
    };
  });
  expect(cipher).toBeInstanceOf(Uint8Array);
  expect(cipher.byteLength).toBeGreaterThan(0);

  await user.click('[data-testid="passcode-lock-change"]');
  await user.see('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]', 'Next');
  await user.type('.tabs-tab.active:not(.from) [data-testid="passcode-enter-input"]', '5678');
  await user.click('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]');
  await user.see('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]', 'Set passcode');
  await user.type('.tabs-tab.active:not(.from) [data-testid="passcode-enter-input"]', '5678');
  await user.click('.tabs-tab.active:not(.from) [data-testid="passcode-enter-submit"]');

  await user.gone('[data-testid="passcode-enter-password"]');
  await user.see('[data-testid="passcode-lock-enabled"]');
  expect(await host.security.verifyPasscode('5678')).toBe(true);
  expect(await host.security.verifyPasscode('1234')).toBe(false);

  await user.click('[data-testid="passcode-lock-turn-off"]');
  await user.click('.popup-confirmation .popup-button.danger');
  await user.gone('[data-testid="passcode-lock-settings"]');
  await user.see('[data-testid="privacy-row-passcode"]', 'Off');
  expect(await host.security.verifyPasscode('5678')).toBe(false);
});
