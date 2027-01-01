import host from '@/host';

export function createPasscodeLockScreenActions(overrides = {}) {
  return {
    isMyPasscode: overrides.isMyPasscode || ((passcode) => host.security.verifyPasscode(passcode)),
    unlockWithPasscode: overrides.unlockWithPasscode || ((passcode) => host.security.unlock(passcode))
  };
}
