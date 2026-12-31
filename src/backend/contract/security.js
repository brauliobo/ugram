export const securityContract = Object.freeze({
  domain: 'security',
  capability: 'core',
  methods: Object.freeze([
    'invokeCrypto',
    'isLocked',
    'isMyPasscode',
    'lock',
    'saveEncryptionKey',
    'toggleLockOthers',
    'toggleStorages',
    'unlockWithPasscode'
  ])
});
