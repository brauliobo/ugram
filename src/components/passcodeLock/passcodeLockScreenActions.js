import backend from '@backend';

export function createPasscodeLockScreenActions(overrides = {}) {
  return {
    isMyPasscode: overrides.isMyPasscode || ((passcode) => backend.security.isMyPasscode(passcode)),
    unlockWithPasscode: overrides.unlockWithPasscode || ((passcode) => backend.security.unlockWithPasscode(passcode))
  };
}
