import { createSpeakersCameraState, getDeviceLabel, getDeviceSettingKey, readAcceptCalls, setAcceptCalls, setDeviceId, updateAuthorizationAcceptCalls } from '@components/vueTabs/speakersAndCameraModel';
describe('speakersAndCameraModel', () => {
    it('maps persisted device preferences into the Vue state shape', () => {
        const state = createSpeakersCameraState({
            callDevices: {
                speakerId: 'speaker-1',
                microphoneId: 'microphone-1',
                cameraId: 'camera-1'
            }
        });
        expect(state).toEqual({
            speakerId: 'speaker-1',
            microphoneId: 'microphone-1',
            cameraId: 'camera-1',
            acceptCalls: true
        });
        expect(getDeviceSettingKey('microphone')).toBe('microphoneId');
    });
    it('updates one device without mutating the previous state', () => {
        const initial = createSpeakersCameraState({ callDevices: {} });
        const next = setDeviceId(initial, 'camera', 'camera-2');
        expect(initial.cameraId).toBe('');
        expect(next.cameraId).toBe('camera-2');
        expect(next.microphoneId).toBe('');
    });
    it('keeps optimistic accept-calls state and authorization flags consistent', () => {
        var _a;
        const initial = createSpeakersCameraState({ callDevices: {} }, true);
        const disabled = setAcceptCalls(initial, false);
        const authorization = updateAuthorizationAcceptCalls({
            hash: 'session-1',
            pFlags: { call_requests_disabled: undefined }
        }, disabled.acceptCalls);
        expect(initial.acceptCalls).toBe(true);
        expect(disabled.acceptCalls).toBe(false);
        expect(readAcceptCalls(authorization.pFlags)).toBe(false);
        expect((_a = updateAuthorizationAcceptCalls(authorization, true).pFlags) === null || _a === void 0 ? void 0 : _a.call_requests_disabled).toBeUndefined();
    });
    it('uses a matching device label and falls back to the default label', () => {
        const devices = [{
                kind: 'audioinput',
                deviceId: 'microphone-1',
                label: 'Desk microphone'
            }];
        expect(getDeviceLabel('audioinput', 'microphone-1', devices, 'Default')).toBe('Desk microphone');
        expect(getDeviceLabel('audioinput', 'missing', devices, 'Default')).toBe('Default');
        expect(getDeviceLabel('audioinput', '', devices, 'Default')).toBe('Default');
    });
});
