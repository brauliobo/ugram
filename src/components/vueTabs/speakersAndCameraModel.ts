export type SpeakersCameraDeviceKind = 'speaker' | 'microphone' | 'camera';
export type SpeakersCameraDeviceKey = 'speakerId' | 'microphoneId' | 'cameraId';

export type SpeakersCameraSettings = {
  callDevices?: {
    speakerId?: string,
    microphoneId?: string,
    cameraId?: string
  }
};

export type SpeakersCameraState = {
  speakerId: string,
  microphoneId: string,
  cameraId: string,
  acceptCalls: boolean
};

export type DeviceLabelSource = {
  kind: MediaDeviceKind,
  deviceId: string,
  label: string
};

export function getDeviceSettingKey(kind: SpeakersCameraDeviceKind): SpeakersCameraDeviceKey {
  switch(kind) {
    case 'speaker':
      return 'speakerId';
    case 'microphone':
      return 'microphoneId';
    case 'camera':
      return 'cameraId';
  }
}

export function createSpeakersCameraState(
  settings: SpeakersCameraSettings,
  acceptCalls = true
): SpeakersCameraState {
  return {
    speakerId: settings.callDevices?.speakerId || '',
    microphoneId: settings.callDevices?.microphoneId || '',
    cameraId: settings.callDevices?.cameraId || '',
    acceptCalls
  };
}

export function setDeviceId(
  state: SpeakersCameraState,
  kind: SpeakersCameraDeviceKind,
  deviceId: string
): SpeakersCameraState {
  return {
    ...state,
    [getDeviceSettingKey(kind)]: deviceId
  } as SpeakersCameraState;
}

export function setAcceptCalls(state: SpeakersCameraState, acceptCalls: boolean): SpeakersCameraState {
  return {...state, acceptCalls};
}

export function readAcceptCalls(pFlags?: {call_requests_disabled?: boolean}): boolean {
  return !pFlags?.call_requests_disabled;
}

export function updateAuthorizationAcceptCalls<T extends {pFlags?: {call_requests_disabled?: boolean}}>(
  authorization: T,
  acceptCalls: boolean
): T {
  return {
    ...authorization,
    pFlags: {
      ...authorization.pFlags,
      call_requests_disabled: acceptCalls ? undefined : true
    }
  };
}

export function getDeviceLabel(
  kind: MediaDeviceKind,
  deviceId: string,
  devices: readonly DeviceLabelSource[],
  defaultLabel: string
): string {
  if(!deviceId) return defaultLabel;

  const device = devices.find((candidate) => {
    return candidate.kind === kind && candidate.deviceId === deviceId;
  });

  return device ? device.label || device.deviceId : defaultLabel;
}
