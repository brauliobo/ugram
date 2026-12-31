import {getTelegramRootScope, requireTelegramProxy} from '../transport';

export const securityBindings = Object.freeze({});

export function createSecurityService() {
  const getPasscodeActions = async(operation) => {
    const {createPasscodeActions} = await import('@lib/passcode/actions');
    return createPasscodeActions({
      apiManagerProxy: requireTelegramProxy(operation),
      rootScope: getTelegramRootScope()
    });
  };

  return {
    invokeCrypto(method, ...args) {
      return requireTelegramProxy('security.invokeCrypto').invokeCrypto(method, ...args);
    },
    isLocked() {
      return requireTelegramProxy('security.isLocked').invoke('isLocked', undefined);
    },
    async isMyPasscode(passcode) {
      const actions = await getPasscodeActions('security.isMyPasscode');
      return await actions.isMyPasscode(passcode);
    },
    lock() {
      return requireTelegramProxy('security.lock').lock();
    },
    saveEncryptionKey(key) {
      return requireTelegramProxy('security.saveEncryptionKey').invoke('saveEncryptionKey', key);
    },
    toggleLockOthers(locked) {
      return requireTelegramProxy('security.toggleLockOthers').invoke('toggleLockOthers', locked);
    },
    toggleStorages(enabled, clearWrite) {
      return requireTelegramProxy('security.toggleStorages').toggleStorages(enabled, clearWrite);
    },
    async unlockWithPasscode(passcode) {
      const actions = await getPasscodeActions('security.unlockWithPasscode');
      return await actions.unlockWithPasscode(passcode);
    }
  };
}
