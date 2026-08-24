import constraintSupported from '@environment/constraintSupport';
import { appSettings } from '@stores/appSettings';
// `deviceId` opt-in: callers pass the persisted choice from
// `appSettings.callDevices.microphoneId`; the helper falls back to the store
// directly so older call sites that built the constraints without explicit
// args keep using the saved device. Empty string ⇒ no constraint ⇒ OS default.
//
// `noiseSuppression` honours the in-call toggle exposed in the settings
// popup; the other audio-DSP constraints (echo cancellation, auto gain) stay
// always-on because they have no user-facing switch yet and disabling either
// makes a call dramatically worse for the remote side.
export default function getAudioConstraints(deviceId) {
    var _a, _b, _c;
    const constraints = {
        channelCount: 2
    };
    const desirable = [
        'echoCancellation',
        'autoGainControl'
    ];
    desirable.forEach((constraint) => {
        if (constraintSupported(constraint)) {
            // @ts-ignore
            constraints[constraint] = true;
        }
    });
    // `noiseSuppression` defaults to true (legacy behavior) — opt-out via the
    // call settings toggle when the user wants to capture ambient sound.
    if (constraintSupported('noiseSuppression')) {
        const enabled = (_b = (_a = appSettings.callDevices) === null || _a === void 0 ? void 0 : _a.noiseSuppression) !== null && _b !== void 0 ? _b : true;
        constraints.noiseSuppression = enabled;
    }
    const id = deviceId !== null && deviceId !== void 0 ? deviceId : (_c = appSettings.callDevices) === null || _c === void 0 ? void 0 : _c.microphoneId;
    if (id) {
        constraints.deviceId = { exact: id };
    }
    return constraints;
}
