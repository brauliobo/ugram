const IS_SCREEN_SHARING_SUPPORTED = !!('getDisplayMedia' in ((navigator === null || navigator === void 0 ? void 0 : navigator.mediaDevices) || {}));
export default IS_SCREEN_SHARING_SUPPORTED;
