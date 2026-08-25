import {describe, expect, it, vi} from 'vitest';
import CALL_STATE from '@lib/calls/callState';
import {createPrivateCallController, createPrivateCallSnapshot} from '@components/call/privateCallController';

function createInstance(overrides = {}) {
  const listeners = new Map();
  return {
    acceptCall: vi.fn(),
    addEventListener: vi.fn((name, callback) => listeners.set(name, callback)),
    connectionState: CALL_STATE.PENDING,
    duration: 0,
    getEmojisFingerprint: vi.fn(async() => ['🔑', '🐳']),
    getMediaState: vi.fn(() => ({})),
    getVideoElement: vi.fn(),
    hangUp: vi.fn(),
    isMuted: true,
    isOutgoing: false,
    isSharingScreen: false,
    isSharingVideo: false,
    removeEventListener: vi.fn((name) => listeners.delete(name)),
    toggleMuted: vi.fn(),
    toggleScreenSharing: vi.fn(),
    toggleVideoSharing: vi.fn(),
    ...overrides,
    listeners
  };
}

describe('private call controller', () => {
  it('projects incoming, connected, and closed states without rendering ownership', () => {
    const incoming = createPrivateCallSnapshot(createInstance());
    const connected = createPrivateCallSnapshot(createInstance({connectionState: CALL_STATE.CONNECTED, duration: 65}));
    const closed = createPrivateCallSnapshot(createInstance({connectionState: CALL_STATE.CLOSED}));

    expect(incoming).toMatchObject({incoming: true, muted: true, statusKey: 'Call.StatusCalling'});
    expect(connected).toMatchObject({connected: true, duration: '01:05'});
    expect(closed).toMatchObject({closed: true, statusKey: 'Call.StatusFailed'});
  });

  it('subscribes once, routes controls, and removes every listener on dispose', async() => {
    const instance = createInstance();
    const onChange = vi.fn();
    const controller = createPrivateCallController({instance, onChange});

    controller.start();
    await Promise.resolve();
    controller.accept();
    controller.toggleMute();
    controller.toggleScreen();
    controller.toggleVideo();
    controller.end();
    controller.dispose();

    expect(instance.addEventListener).toHaveBeenCalledTimes(2);
    expect(instance.removeEventListener).toHaveBeenCalledTimes(2);
    expect(instance.acceptCall).toHaveBeenCalledOnce();
    expect(instance.toggleMuted).toHaveBeenCalledOnce();
    expect(instance.toggleScreenSharing).toHaveBeenCalledOnce();
    expect(instance.toggleVideoSharing).toHaveBeenCalledOnce();
    expect(instance.hangUp).toHaveBeenCalledWith('phoneCallDiscardReasonHangup');
    expect(onChange).toHaveBeenCalled();
  });
});
