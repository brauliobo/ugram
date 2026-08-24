export function getDeviceSettingKey(kind) {
    switch (kind) {
        case 'speaker':
            return 'speakerId';
        case 'microphone':
            return 'microphoneId';
        case 'camera':
            return 'cameraId';
    }
}
export function createSpeakersCameraState(settings, acceptCalls = true) {
    var _a, _b, _c;
    return {
        speakerId: ((_a = settings.callDevices) === null || _a === void 0 ? void 0 : _a.speakerId) || '',
        microphoneId: ((_b = settings.callDevices) === null || _b === void 0 ? void 0 : _b.microphoneId) || '',
        cameraId: ((_c = settings.callDevices) === null || _c === void 0 ? void 0 : _c.cameraId) || '',
        acceptCalls
    };
}
export function setDeviceId(state, kind, deviceId) {
    return Object.assign(Object.assign({}, state), { [getDeviceSettingKey(kind)]: deviceId });
}
export function setAcceptCalls(state, acceptCalls) {
    return Object.assign(Object.assign({}, state), { acceptCalls });
}
export function readAcceptCalls(pFlags) {
    return !(pFlags === null || pFlags === void 0 ? void 0 : pFlags.call_requests_disabled);
}
export function updateAuthorizationAcceptCalls(authorization, acceptCalls) {
    return Object.assign(Object.assign({}, authorization), { pFlags: Object.assign(Object.assign({}, authorization.pFlags), { call_requests_disabled: acceptCalls ? undefined : true }) });
}
export function getDeviceLabel(kind, deviceId, devices, defaultLabel) {
    if (!deviceId)
        return defaultLabel;
    const device = devices.find((candidate) => {
        return candidate.kind === kind && candidate.deviceId === deviceId;
    });
    return device ? device.label || device.deviceId : defaultLabel;
}
