import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import {createUserPreferencesStore} from '@lib/userPreferences';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import {
  DEFAULT_PTT_SETTINGS,
  PUSH_TO_TALK_NAMESPACE,
  capturePttShortcut,
  createPttController,
  formatPttShortcut,
  getPushToTalkSettings,
  normalizePttShortcut,
  resetPushToTalkShortcut,
  setPushToTalkSettings
} from '@components/groupCall/pttController';

vi.mock('@lib/calls/e2e/encryptWorkerHost', () => ({
  EncryptWorkerHost: class EncryptWorkerHost {
    terminate() {
      return Promise.resolve();
    }
  }
}));

import GroupCallInstance from '@lib/calls/groupCallInstance';
import {registerCallDevicePreferencesPort, registerPttControllerPort} from '@lib/calls/ports';
import {mountVueRegion, VueRegionMode} from '@/vue';
import SpeakersAndCameraTab from '@components/vueTabs/SpeakersAndCameraTab.vue';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key)
  };
}

function createMockGroupCall(initial = {}) {
  const listeners = new Map();
  const state = {
    isMuted: initial.isMuted ?? true,
    isSharingAudio: initial.isSharingAudio ?? false,
    isClosing: initial.isClosing ?? false,
    canSelfUnmute: initial.canSelfUnmute ?? true,
    callState: initial.state ?? (initial.isMuted === false ? GROUP_CALL_STATE.UNMUTED : GROUP_CALL_STATE.MUTED)
  };
  const requestAudioSource = vi.fn(async() => {
    state.isSharingAudio = true;
  });
  const setMuted = vi.fn();
  const toggleMuted = vi.fn(async() => {
    state.isMuted = !state.isMuted;
    state.callState = state.isMuted ? GROUP_CALL_STATE.MUTED : GROUP_CALL_STATE.UNMUTED;
    dispatch('state', state.callState);
  });
  function dispatch(name, payload) {
    for(const fn of listeners.get(name) || []) {
      fn(payload);
    }
  }
  const groupCall = {
    get isMuted() {
      return state.isMuted;
    },
    get isSharingAudio() {
      return state.isSharingAudio;
    },
    get isClosing() {
      return state.isClosing;
    },
    get state() {
      return state.callState;
    },
    get participant() {
      return {
        pFlags: {
          can_self_unmute: state.canSelfUnmute,
          muted: state.isMuted || undefined
        }
      };
    },
    streamManager: {
      inputStream: {
        getAudioTracks: () => []
      }
    },
    requestAudioSource,
    setMuted,
    toggleMuted,
    addEventListener(name, fn) {
      if(!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(fn);
    },
    removeEventListener(name, fn) {
      listeners.get(name)?.delete(fn);
    },
    emitState(nextState) {
      state.callState = nextState;
      state.isClosing = nextState === GROUP_CALL_STATE.CLOSED;
      if(nextState === GROUP_CALL_STATE.UNMUTED) state.isMuted = false;
      if(nextState === GROUP_CALL_STATE.MUTED || nextState === GROUP_CALL_STATE.MUTED_BY_ADMIN) state.isMuted = true;
      dispatch('state', nextState);
    }
  };
  return {groupCall, requestAudioSource, setMuted, state, toggleMuted};
}

function makeKeyEvent(type, init = {}) {
  return new KeyboardEvent(type, {
    bubbles: true,
    cancelable: true,
    ...init
  });
}

describe('Push-to-Talk settings & shortcut helpers', () => {
  it('persists and normalizes settings via userPreferences pushToTalk namespace', () => {
    const prefs = createUserPreferencesStore({storage: createMemoryStorage()});
    expect(getPushToTalkSettings(prefs)).toEqual(DEFAULT_PTT_SETTINGS);

    const updated = setPushToTalkSettings({
      enabled: true,
      shortcut: 'ctrl+v',
      releaseDelayMs: 500
    }, prefs);
    expect(updated).toEqual({
      enabled: true,
      shortcut: 'Ctrl+KeyV',
      releaseDelayMs: 500
    });
    expect(prefs.getNamespace(PUSH_TO_TALK_NAMESPACE)).toEqual(updated);

    const reset = resetPushToTalkShortcut(prefs);
    expect(reset.shortcut).toBe('Space');
    expect(reset.enabled).toBe(true);
    expect(reset.releaseDelayMs).toBe(500);
  });

  it('normalizes, captures, and formats shortcuts cleanly', () => {
    expect(normalizePttShortcut(' ')).toBe('Space');
    expect(normalizePttShortcut('shift+ctrl+t')).toBe('Ctrl+Shift+KeyT');
    expect(formatPttShortcut('Ctrl+Shift+KeyT')).toBe('Ctrl + Shift + T');
    expect(formatPttShortcut('Space')).toBe('Space');

    expect(capturePttShortcut(makeKeyEvent('keydown', {code: 'ControlLeft', key: 'Control', ctrlKey: true}))).toBeNull();
    expect(capturePttShortcut(makeKeyEvent('keydown', {code: 'Space', key: ' ', ctrlKey: true}))).toBe('Ctrl+Space');
    expect(capturePttShortcut(makeKeyEvent('keydown', {code: 'F9', key: 'F9'}))).toBe('F9');
  });
});

describe('PttController', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('keeps mic muted by default when enabled on an unmuted call', async() => {
    const prefs = createUserPreferencesStore({storage: createMemoryStorage()});
    setPushToTalkSettings({enabled: true, shortcut: 'Space', releaseDelayMs: 200}, prefs);
    const {groupCall, toggleMuted} = createMockGroupCall({isMuted: false, isSharingAudio: true});

    const controller = createPttController({groupCall, userPreferences: prefs, target: window});
    await vi.runAllTimersAsync();

    expect(toggleMuted).toHaveBeenCalledTimes(1);
    expect(groupCall.isMuted).toBe(true);
    expect(controller.isTalking).toBe(false);
    controller.destroy();
  });

  it('unmutes on keydown, ignores repeat, holds through releaseDelayMs, then re-mutes', async() => {
    const prefs = createUserPreferencesStore({storage: createMemoryStorage()});
    setPushToTalkSettings({enabled: true, shortcut: 'Space', releaseDelayMs: 200}, prefs);
    const {groupCall, requestAudioSource, toggleMuted} = createMockGroupCall({isMuted: true, isSharingAudio: false});
    const talkingChanges = [];

    const controller = createPttController({
      groupCall,
      userPreferences: prefs,
      target: window,
      onTalkingChange: (talking) => talkingChanges.push(talking)
    });

    window.dispatchEvent(makeKeyEvent('keydown', {code: 'Space', key: ' '}));
    await Promise.resolve();
    await Promise.resolve();

    expect(controller.isTalking).toBe(true);
    expect(requestAudioSource).toHaveBeenCalledTimes(1);
    expect(toggleMuted).toHaveBeenCalledTimes(1);
    expect(groupCall.isMuted).toBe(false);

    // Repeat keydown should be ignored
    window.dispatchEvent(makeKeyEvent('keydown', {code: 'Space', key: ' ', repeat: true}));
    await Promise.resolve();
    expect(toggleMuted).toHaveBeenCalledTimes(1);

    // Keyup starts releaseDelayMs hold
    window.dispatchEvent(makeKeyEvent('keyup', {code: 'Space', key: ' '}));
    vi.advanceTimersByTime(199);
    expect(controller.isTalking).toBe(true);
    expect(groupCall.isMuted).toBe(false);

    // Re-pressing before delay expires keeps mic open without re-muting
    window.dispatchEvent(makeKeyEvent('keydown', {code: 'Space', key: ' '}));
    vi.advanceTimersByTime(300);
    expect(controller.isTalking).toBe(true);
    expect(groupCall.isMuted).toBe(false);
    expect(toggleMuted).toHaveBeenCalledTimes(1);

    // Final release mutes after 200ms
    window.dispatchEvent(makeKeyEvent('keyup', {code: 'Space', key: ' '}));
    vi.advanceTimersByTime(200);
    await Promise.resolve();
    await Promise.resolve();

    expect(controller.isTalking).toBe(false);
    expect(groupCall.isMuted).toBe(true);
    expect(toggleMuted).toHaveBeenCalledTimes(2);
    expect(talkingChanges).toEqual([true, false]);

    controller.destroy();
  });

  it('ignores plain keys in editable inputs but allows modifier combos', async() => {
    const prefs = createUserPreferencesStore({storage: createMemoryStorage()});
    setPushToTalkSettings({enabled: true, shortcut: 'Space', releaseDelayMs: 0}, prefs);
    const {groupCall, toggleMuted} = createMockGroupCall({isMuted: true, isSharingAudio: true});
    const controller = createPttController({groupCall, userPreferences: prefs, target: window});

    const input = document.createElement('input');
    input.type = 'text';
    document.body.append(input);

    // Plain Space inside text input is ignored
    input.dispatchEvent(makeKeyEvent('keydown', {code: 'Space', key: ' '}));
    await Promise.resolve();
    expect(controller.isTalking).toBe(false);
    expect(toggleMuted).not.toHaveBeenCalled();

    // Modifier combo (Ctrl+Space) works even inside text input
    setPushToTalkSettings({shortcut: 'Ctrl+Space'}, prefs);
    input.dispatchEvent(makeKeyEvent('keydown', {code: 'Space', key: ' ', ctrlKey: true}));
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.isTalking).toBe(true);
    expect(groupCall.isMuted).toBe(false);

    // Releasing Ctrl modifier releases talking immediately (releaseDelayMs = 0)
    input.dispatchEvent(makeKeyEvent('keyup', {code: 'ControlLeft', key: 'Control'}));
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.isTalking).toBe(false);
    expect(groupCall.isMuted).toBe(true);

    controller.destroy();
  });

  it('releases talking on window blur and cleans up on destroy', async() => {
    const prefs = createUserPreferencesStore({storage: createMemoryStorage()});
    setPushToTalkSettings({enabled: true, shortcut: 'KeyV', releaseDelayMs: 500}, prefs);
    const {groupCall, toggleMuted} = createMockGroupCall({isMuted: true, isSharingAudio: true});
    const controller = createPttController({groupCall, userPreferences: prefs, target: window});

    window.dispatchEvent(makeKeyEvent('keydown', {code: 'KeyV', key: 'v'}));
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.isTalking).toBe(true);

    window.dispatchEvent(new Event('blur'));
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.isTalking).toBe(false);
    expect(groupCall.isMuted).toBe(true);

    controller.destroy();
    window.dispatchEvent(makeKeyEvent('keydown', {code: 'KeyV', key: 'v'}));
    await Promise.resolve();
    expect(controller.isTalking).toBe(false);
    expect(toggleMuted).toHaveBeenCalledTimes(2);
  });
});

describe('GroupCallInstance Push-to-Talk integration', () => {
  let unregisterDevicePrefs;
  let unregisterPttPort;
  let restoreBackend;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    unregisterDevicePrefs = registerCallDevicePreferencesPort({
      getPrefs: () => ({}),
      clearStaleDevice: () => {}
    });
    unregisterPttPort = registerPttControllerPort(createPttController);
  });

  afterEach(() => {
    restoreBackend?.();
    restoreBackend = undefined;
    unregisterPttPort?.();
    unregisterPttPort = undefined;
    unregisterDevicePrefs?.();
    unregisterDevicePrefs = undefined;
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('wires pttController to GroupCallInstance and cleans up on hangUp/cleanup', async() => {
    const prefs = createUserPreferencesStore({storage: createMemoryStorage()});
    setPushToTalkSettings({enabled: true, shortcut: 'Space', releaseDelayMs: 100}, prefs);

    restoreBackend = mockBackend({
      calls: {
        updateParticipant: vi.fn(async({participant, options}) => {
          if(options?.muted !== undefined && participant?.pFlags?.self) {
            if(options.muted) participant.pFlags.muted = true;
            else delete participant.pFlags.muted;
          }
        }),
        hangUp: vi.fn(async() => {})
      }
    });
    const instance = new GroupCallInstance({
      id: '9001',
      chatId: 123,
      pttOptions: {userPreferences: prefs, target: window}
    });

    const audioTrack = {kind: 'audio', enabled: false};
    const streamManager = {
      hasInputTrackKind: vi.fn(() => true),
      inputStream: {getAudioTracks: () => [audioTrack]},
      stop: vi.fn()
    };
    const connection = {iceConnectionState: 'connected'};
    instance.connections = {
      main: {
        connection,
        streamManager,
        sources: {audio: {source: 1}},
        closeConnectionAndStream: vi.fn(() => {
          connection.iceConnectionState = 'closed';
        })
      }
    };
    instance.participant = {
      pFlags: {self: true, can_self_unmute: true, muted: true}
    };

    const requestAudioSpy = vi.spyOn(instance, 'requestAudioSource').mockResolvedValue(undefined);
    const toggleMutedSpy = vi.spyOn(instance, 'toggleMuted');
    const pttEvents = [];
    instance.addEventListener('ptt', (payload) => pttEvents.push(payload));

    window.dispatchEvent(makeKeyEvent('keydown', {code: 'Space', key: ' '}));
    await vi.runAllTimersAsync();

    expect(instance.isPushToTalkTalking).toBe(true);
    expect(requestAudioSpy).toHaveBeenCalled();
    expect(toggleMutedSpy).toHaveBeenCalledTimes(1);
    expect(instance.isMuted).toBe(false);
    expect(pttEvents).toEqual([{isTalking: true}]);

    window.dispatchEvent(makeKeyEvent('keyup', {code: 'Space', key: ' '}));
    vi.advanceTimersByTime(100);
    await vi.runAllTimersAsync();

    expect(instance.isPushToTalkTalking).toBe(false);
    expect(instance.isMuted).toBe(true);
    expect(toggleMutedSpy).toHaveBeenCalledTimes(2);
    expect(pttEvents).toEqual([{isTalking: true}, {isTalking: false}]);

    // Hang up triggers CLOSED -> cleanup -> destroys pttController
    await instance.hangUp();
    expect(instance.pttController).toBeUndefined();

    // Subsequent key presses do nothing
    window.dispatchEvent(makeKeyEvent('keydown', {code: 'Space', key: ' '}));
    await vi.runAllTimersAsync();
    expect(toggleMutedSpy).toHaveBeenCalledTimes(2);
  });
});

describe('SpeakersAndCameraTab Push-to-Talk UI (Pure Vapor)', () => {
  let unregisterDevicePrefs;

  beforeEach(() => {
    unregisterDevicePrefs = registerCallDevicePreferencesPort({
      getPrefs: () => ({}),
      clearStaleDevice: () => {}
    });
  });

  afterEach(() => {
    unregisterDevicePrefs?.();
    unregisterDevicePrefs = undefined;
    document.body.replaceChildren();
  });

  function mountTab(prefs) {
    const host = document.createElement('div');
    document.body.append(host);
    const settingsSnapshot = {callDevices: {}};
    const settingsAdapter = {
      getSnapshot: () => settingsSnapshot,
      setPath: vi.fn(async() => {}),
      subscribe: () => () => {}
    };
    const i18nAdapter = {
      t: (key) => (key === 'Reset' ? 'Reset' : key),
      getSnapshot: () => ({isRTL: false}),
      subscribe: () => () => {}
    };
    const accountManager = {
      getAuthorizations: vi.fn(async() => ({authorizations: []})),
      changeAuthorizationSettings: vi.fn(async() => {})
    };
    const mediaDevices = {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      enumerateDevices: vi.fn(async() => [])
    };
    const acquireStream = vi.fn(() => ({
      dispose: vi.fn(),
      promise: Promise.resolve(null)
    }));

    const handle = mountVueRegion({
      component: SpeakersAndCameraTab,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        accountManager,
        acquireStream,
        applyDeviceToActiveCall: vi.fn(),
        i18nAdapter,
        mediaDevices,
        settingsAdapter,
        userPreferences: prefs
      }
    });
    return {host, handle};
  }

  it('toggles PTT, captures custom hotkey, resets shortcut, and selects release delay', async() => {
    const prefs = createUserPreferencesStore({storage: createMemoryStorage()});
    const {host, handle} = mountTab(prefs);
    await nextTick();

    const section = host.querySelector('[data-testid="speakers-camera-ptt-section"]');
    expect(section).not.toBeNull();
    expect(section.textContent).toContain('Push-to-Talk');
    expect(section.textContent).toContain('Enable Push-to-Talk');

    // Toggle Enable Push-to-Talk
    const toggle = host.querySelector('[data-testid="speakers-camera-ptt-enabled"]');
    expect(toggle.checked).toBe(false);
    toggle.checked = true;
    toggle.dispatchEvent(new Event('change', {bubbles: true}));
    await nextTick();
    expect(getPushToTalkSettings(prefs).enabled).toBe(true);

    // Hotkey capture: click -> "Press keys..." -> capture Ctrl+KeyM -> Reset
    const captureBtn = host.querySelector('[data-testid="speakers-camera-ptt-shortcut"]');
    const resetBtn = host.querySelector('[data-testid="speakers-camera-ptt-reset"]');
    expect(captureBtn.textContent.trim()).toBe('Space');
    expect(resetBtn.disabled).toBe(true);

    captureBtn.click();
    await nextTick();
    expect(captureBtn.textContent.trim()).toBe('Press keys...');

    // Modifier-only key keeps capturing
    window.dispatchEvent(makeKeyEvent('keydown', {code: 'ControlLeft', key: 'Control', ctrlKey: true}));
    await nextTick();
    expect(captureBtn.textContent.trim()).toBe('Press keys...');

    // Full combo saves and exits capture
    window.dispatchEvent(makeKeyEvent('keydown', {code: 'KeyM', key: 'm', ctrlKey: true}));
    await nextTick();
    expect(captureBtn.textContent.trim()).toBe('Ctrl + M');
    expect(getPushToTalkSettings(prefs).shortcut).toBe('Ctrl+KeyM');
    expect(resetBtn.disabled).toBe(false);

    // Escape cancels capture without overwriting
    captureBtn.click();
    await nextTick();
    expect(captureBtn.textContent.trim()).toBe('Press keys...');
    window.dispatchEvent(makeKeyEvent('keydown', {code: 'Escape', key: 'Escape'}));
    await nextTick();
    expect(captureBtn.textContent.trim()).toBe('Ctrl + M');

    // Reset restores Space
    resetBtn.click();
    await nextTick();
    expect(captureBtn.textContent.trim()).toBe('Space');
    expect(getPushToTalkSettings(prefs).shortcut).toBe('Space');

    // Release delay selector has 0, 100, 200, 500 ms and persists
    const delaySelect = host.querySelector('[data-testid="speakers-camera-ptt-delay"]');
    delaySelect.click();
    await nextTick();
    const optionLabels = [...document.body.querySelectorAll('.standard-select-menu .standard-select-option-label')]
      .map((opt) => opt.textContent.trim());
    expect(optionLabels).toEqual(['0 ms', '100 ms', '200 ms', '500 ms']);

    document.body.querySelector('.standard-select-menu [data-value="500"]').click();
    await nextTick();
    expect(getPushToTalkSettings(prefs).releaseDelayMs).toBe(500);

    handle.unmount();
  });
});
