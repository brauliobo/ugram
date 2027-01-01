import {requireHostProxy} from '@/host/runtime';

async function getPasscodeActions() {
  const {createPasscodeActions} = await import('@lib/passcode/actions');
  return createPasscodeActions();
}

export const security = Object.freeze({
  invokeCrypto(method, ...args) {
    return requireHostProxy('security.invokeCrypto').invokeCrypto(method, ...args);
  },
  isLocked() {
    return requireHostProxy('security.isLocked').invoke('isLocked', undefined);
  },
  async verifyPasscode(passcode) {
    const actions = await getPasscodeActions();
    return actions.isMyPasscode(passcode);
  },
  lock() {
    return requireHostProxy('security.lock').lock();
  },
  saveEncryptionKey(key) {
    return requireHostProxy('security.saveEncryptionKey').invoke('saveEncryptionKey', key);
  },
  toggleLockOtherTabs(locked) {
    return requireHostProxy('security.toggleLockOtherTabs').invoke('toggleLockOthers', locked);
  },
  toggleStorages(enabled, clearWrite) {
    return requireHostProxy('security.toggleStorages').toggleStorages(enabled, clearWrite);
  },
  async unlock(passcode) {
    const actions = await getPasscodeActions();
    return actions.unlockWithPasscode(passcode);
  }
});

export default security;
