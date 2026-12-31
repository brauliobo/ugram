import {
  DEFAULT_PTT_SETTINGS,
  PTT_RELEASE_DELAY_OPTIONS,
  getPushToTalkSettings,
  normalizePttSettings
} from '@components/groupCall/pttController';

export const PUSH_TO_TALK_DELAY_OPTIONS = PTT_RELEASE_DELAY_OPTIONS.map((value) => ({
  label: `${value} ms`,
  value
}));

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

export function createSpeakersCameraState(settings, acceptCalls = true, pttSettings = getPushToTalkSettings()) {
  const callDevices = settings.callDevices || {};
  const ptt = normalizePttSettings(pttSettings || DEFAULT_PTT_SETTINGS);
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
    pttCapturing: false,
    pttEnabled: ptt.enabled,
    pttReleaseDelayMs: ptt.releaseDelayMs,
    pttShortcut: ptt.shortcut,
    speakerId: callDevices.speakerId || ''
  };
}

export function applyPttSettingsToState(state, pttSettings) {
  const ptt = normalizePttSettings(pttSettings);
  state.pttEnabled = ptt.enabled;
  state.pttShortcut = ptt.shortcut;
  state.pttReleaseDelayMs = ptt.releaseDelayMs;
}

import backend from '@backend';

export function readAcceptCalls(authorization) {
  return !backend.model.peer.isCallRequestsDisabled(authorization) && !authorization?.call_requests_disabled;
}

export function updateAuthorizationAcceptCalls(authorization, acceptCalls) {
  return backend.model.auth.withAuthorizationCallRequestsDisabled(authorization, !acceptCalls);
}

export function getDeviceLabel(kind, deviceId, devices, defaultLabel) {
  if(!deviceId) return defaultLabel;
  const device = devices.find((candidate) => {
    return candidate.kind === kind && candidate.deviceId === deviceId;
  });
  return device ? device.label || device.deviceId : defaultLabel;
}
