export function getDeviceSettingKey(kind) {
  switch(kind) {
    case 'speaker':
      return 'speakerId';
    case 'microphone':
      return 'microphoneId';
    case 'camera':
      return 'cameraId';
  }
}

export function createSpeakersCameraState(settings, acceptCalls = true) {
  const callDevices = settings.callDevices || {};
  return {
    acceptCalls,
    acceptCallsSaving: false,
    authError: undefined,
    authLoading: true,
    cameraId: callDevices.cameraId || '',
    currentAuthorization: undefined,
    deviceSaveError: undefined,
    devices: [],
    devicesError: undefined,
    devicesLoading: true,
    microphoneId: callDevices.microphoneId || '',
    pickerKind: undefined,
    previewError: undefined,
    previewLoading: true,
    previewStream: undefined,
    speakerId: callDevices.speakerId || ''
  };
}

export function readAcceptCalls(pFlags) {
  return !pFlags?.call_requests_disabled;
}

export function updateAuthorizationAcceptCalls(authorization, acceptCalls) {
  return {
    ...authorization,
    pFlags: {
      ...authorization.pFlags,
      call_requests_disabled: acceptCalls ? undefined : true
    }
  };
}

export function getDeviceLabel(kind, deviceId, devices, defaultLabel) {
  if(!deviceId) return defaultLabel;
  const device = devices.find((candidate) => {
    return candidate.kind === kind && candidate.deviceId === deviceId;
  });
  return device ? device.label || device.deviceId : defaultLabel;
}
