import {
  createSpeakersCameraState,
  getDeviceLabel,
  getDeviceSettingKey,
  readAcceptCalls,
  updateAuthorizationAcceptCalls
} from '@components/vueTabs/speakersAndCameraModel';

describe('speakersAndCameraModel', () => {
  it('maps persisted device preferences into a complete neutral state', () => {
    const state = createSpeakersCameraState({
      callDevices: {
        cameraId: 'camera-1',
        microphoneId: 'microphone-1',
        speakerId: 'speaker-1'
      }
    });

    expect(state).toMatchObject({
      acceptCalls: true,
      authLoading: true,
      cameraId: 'camera-1',
      devices: [],
      devicesLoading: true,
      microphoneId: 'microphone-1',
      previewLoading: true,
      speakerId: 'speaker-1'
    });
    expect(getDeviceSettingKey('microphone')).toBe('microphoneId');
  });

  it('keeps optimistic accept-calls state and authorization flags consistent', () => {
    const authorization = updateAuthorizationAcceptCalls({
      hash: 'session-1',
      pFlags: {call_requests_disabled: undefined}
    }, false);

    expect(readAcceptCalls(authorization.pFlags)).toBe(false);
    expect(updateAuthorizationAcceptCalls(authorization, true).pFlags?.call_requests_disabled).toBeUndefined();
  });

  it('uses a matching device label and falls back to the default label', () => {
    const devices = [{
      deviceId: 'microphone-1',
      kind: 'audioinput',
      label: 'Desk microphone'
    }];

    expect(getDeviceLabel('audioinput', 'microphone-1', devices, 'Default')).toBe('Desk microphone');
    expect(getDeviceLabel('audioinput', 'missing', devices, 'Default')).toBe('Default');
    expect(getDeviceLabel('audioinput', '', devices, 'Default')).toBe('Default');
  });
});
