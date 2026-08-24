import { appSettings } from '@stores/appSettings';
// `deviceId` mirrors getAudioConstraints — when the user has picked a camera
// in the Speakers-and-Camera settings tab, propagate it here so
// `getUserMedia({video})` picks up the chosen device. Falls back to OS default.
//
// Uses `ideal` instead of `min` for resolution/framerate. Strict `min`
// constraints turn into a hard OverconstrainedError when paired with a
// `deviceId: {exact: ...}` lookup because the browser can't fall back to a
// different camera; observed locally with FaceTime HD whose framerate steps
// don't include the requested 24–30 window. With `ideal` the browser picks
// the closest mode the chosen device actually supports.
export default function getVideoConstraints(deviceId) {
    var _a;
    const constraints = {
        width: { ideal: 1280, max: 1920 },
        height: { ideal: 720, max: 1080 },
        frameRate: { ideal: 30, max: 30 }
    };
    const id = deviceId !== null && deviceId !== void 0 ? deviceId : (_a = appSettings.callDevices) === null || _a === void 0 ? void 0 : _a.cameraId;
    if (id) {
        constraints.deviceId = { exact: id };
    }
    return constraints;
}
