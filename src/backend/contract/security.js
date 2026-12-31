import {defineDomainContract, command, query} from './declare';

export const securityContract = defineDomainContract({
  domain: 'security',
  methods: {
    invokeCrypto: command({feature: 'core'}),
    isLocked: query({feature: 'core'}),
    isMyPasscode: query({feature: 'core'}),
    lock: command({feature: 'core'}),
    saveEncryptionKey: command({feature: 'core'}),
    toggleLockOthers: command({feature: 'core'}),
    toggleStorages: command({feature: 'core'}),
    unlockWithPasscode: command({feature: 'core'})
  }
});
