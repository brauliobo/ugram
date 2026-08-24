var _a;
const IS_GEOLOCATION_SUPPORTED = !!((_a = navigator === null || navigator === void 0 ? void 0 : navigator.geolocation) === null || _a === void 0 ? void 0 : _a.getCurrentPosition) && false;
export default IS_GEOLOCATION_SUPPORTED;
