import {afterEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  getPeerTitle: vi.fn(() => Promise.resolve('Source chat')),
  createVuePopup: vi.fn(),
  checkUsername: vi.fn()
}));

vi.mock('@/vue', () => ({
  VueRegionMode: {PURE_VAPOR: 'pure-vapor'}
}));

vi.mock('@components/popups/vuePopupLifecycle', () => ({
  createVuePopup: (...args) => {
    mocks.createVuePopup(...args);
    return {
      destroyed: false,
      addEventListener: vi.fn(),
      show: vi.fn(),
      hide: vi.fn(),
      forceHide: vi.fn(),
      requestClose: vi.fn(),
      getSnapshot: vi.fn()
    };
  }
}));

vi.mock('@components/wrappers/getPeerTitle', () => ({
  default: mocks.getPeerTitle
}));

vi.mock('@backend', () => ({
  default: {
    bots: {
      checkUsername: mocks.checkUsername
    }
  }
}));

vi.mock('@lib/rootScope', () => ({
  default: {
    managers: {
      appBotsManager: {
        checkUsername: mocks.checkUsername
      }
    }
  }
}));

vi.mock('@lib/langPack', () => ({
  default: {format: (key) => key}
}));

vi.mock('./CreateBotPopup.vue', () => ({default: {}}));

import {CreateBotController, getBotNameError, getBotUsernameStatusKey, getFullBotUsername, validateBotUsername} from './createBotController';

afterEach(() => {
  vi.useRealTimers();
  mocks.createVuePopup.mockClear();
  mocks.getPeerTitle.mockClear();
  mocks.checkUsername.mockReset();
});

describe('create bot controller', () => {
  it('validates the username suffix rules before contacting the manager', () => {
    expect(validateBotUsername('')).toEqual({state: 'idle'});
    expect(validateBotUsername('1bot')).toEqual({state: 'invalid', reason: 'mustStartLetter'});
    expect(validateBotUsername('ab')).toEqual({state: 'invalid', reason: 'tooShort'});
    expect(validateBotUsername('good_name')).toBeUndefined();
    expect(getBotNameError(' My bot ')).toBeUndefined();
    expect(getBotUsernameStatusKey({state: 'loading'})).toBe('CreateBot.Username.Checking');
    expect(getFullBotUsername('good_name')).toBe('good_namebot');
  });

  it('debounces availability and ignores stale results', async() => {
    vi.useFakeTimers();
    mocks.checkUsername.mockResolvedValue('available');
    const controller = new CreateBotController({requestingPeerId: 10});
    const states = [];
    controller.subscribe((snapshot) => states.push(snapshot));
    controller.setUsername('good_name');
    vi.advanceTimersByTime(499);
    expect(mocks.checkUsername).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    await Promise.resolve();
    expect(mocks.checkUsername).toHaveBeenCalledWith('good_namebot');
    expect(controller.getSnapshot().usernameStatus).toEqual({state: 'available'});
    expect(states.at(-1).username).toBe('good_name');
  });

  it('submits a valid bot and closes only after the caller succeeds', async() => {
    const onCreate = vi.fn().mockResolvedValue(true);
    const controller = new CreateBotController({onCreate});
    controller.update({botName: ' My bot ', username: 'my_bot', usernameStatus: {state: 'available'}});
    await expect(controller.submit()).resolves.toBe(true);
    expect(onCreate).toHaveBeenCalledWith({name: 'My bot', username: 'my_botbot'});
    expect(controller.popup.hide).toHaveBeenCalled();
  });
});
