export default function constraintSupported(constraint) {
    var _a;
    return (!!((_a = navigator === null || navigator === void 0 ? void 0 : navigator.mediaDevices) === null || _a === void 0 ? void 0 : _a.getSupportedConstraints()))[constraint];
}
