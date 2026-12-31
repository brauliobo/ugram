import {createPasscodeActions} from '@lib/passcode/actions';
import {getTelegramRootScope, requireTelegramProxy} from '../transport';

export const securityBindings = Object.freeze({});

export function createSecurityService() {
  const getPasscodeActions = (operation) => createPasscodeActions({
    apiManagerProxy: requireTelegramProxy(operation),
    rootScope: getTelegramRootScope()
  });

  return {
    invokeCrypto(method, ...args) {
      return requireTelegramProxy('security.invokeCrypto').invokeCrypto(method, ...args);
    },
    isLocked() {
      return requireTelegramProxy('security.isLocked').invoke('isLocked', undefined);
    },
    isMyPasscode(passcode) {
      return getPasscodeActions('security.isMyPasscode').isMyPasscode(passcode);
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
    unlockWithPasscode(passcode) {
      return getPasscodeActions('security.unlockWithPasscode').unlockWithPasscode(passcode);
    }
  };
}
