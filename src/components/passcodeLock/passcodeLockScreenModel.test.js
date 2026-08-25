import {
  createPasscodeLockScreenController,
  MAX_PASSCODE_ATTEMPTS,
  PASSCODE_ATTEMPT_TIMEOUT_MS
} from '@components/passcodeLock/passcodeLockScreenModel';

function createFixture(correctPasscode = '1234') {
  let now = 1000;
  let settings = {passcode: {}};
  const calls = [];
  const controller = createPasscodeLockScreenController({
    actions: {
      isMyPasscode: async(value) => value === correctPasscode,
      unlockWithPasscode: async(value) => calls.push(['unlock', value])
    },
    getTotalAccounts: async() => 2,
    now: () => now,
    onInput: () => calls.push(['input']),
    onUnlock: () => calls.push(['unlocked']),
    storage: {
      get: async() => settings,
      set: async(value) => settings = structuredClone(value.settings)
    }
  });
  return {calls, controller, getSettings: () => settings, setNow: (value) => now = value};
}

describe('passcode lock screen controller', () => {
  it('loads account context and unlocks with the verified passcode', async() => {
    const fixture = createFixture();
    await fixture.controller.load();
    fixture.controller.setPasscode('1234');

    expect(await fixture.controller.submit()).toBe(true);
    expect(fixture.controller.getState()).toMatchObject({passcode: '', totalAccounts: 2});
    expect(fixture.calls).toEqual([['input'], ['unlock', '1234'], ['unlocked']]);
  });

  it('persists and clears the attempt timeout at the security boundary', async() => {
    const fixture = createFixture();
    for(let attempt = 0; attempt <= MAX_PASSCODE_ATTEMPTS; attempt++) {
      fixture.controller.setPasscode('wrong');
      await fixture.controller.submit();
    }

    expect(fixture.controller.getState().error).toBe('PasscodeLock.TooManyAttempts');
    expect(fixture.getSettings().passcode.canAttemptAgainOn).toBe(1000 + PASSCODE_ATTEMPT_TIMEOUT_MS);

    fixture.setNow(1000 + PASSCODE_ATTEMPT_TIMEOUT_MS + 1);
    fixture.controller.setPasscode('1234');
    expect(await fixture.controller.submit()).toBe(true);
    expect(fixture.getSettings().passcode.canAttemptAgainOn).toBeNull();
  });

  it('forgets secret state and suppresses updates after disposal', () => {
    const fixture = createFixture();
    const states = [];
    fixture.controller.subscribe((state) => states.push(state));
    fixture.controller.setPasscode('secret');
    fixture.controller.dispose();
    fixture.controller.setPasscode('still-secret');
    expect(states.at(-1).passcode).toBe('secret');
    expect(fixture.controller.getState().passcode).toBe('');
  });
});
