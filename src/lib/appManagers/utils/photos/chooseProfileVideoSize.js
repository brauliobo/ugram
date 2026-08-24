export default function chooseProfileVideoSize(photo, want = 'preview') {
    var _a;
    const sizes = (_a = photo.video_sizes) === null || _a === void 0 ? void 0 : _a.filter((s) => s._ === 'videoSize');
    if (!(sizes === null || sizes === void 0 ? void 0 : sizes.length))
        return undefined;
    if (want === 'preview') {
        return sizes.find((s) => s.type === 'p') ||
            sizes.reduce((min, s) => (s.size < min.size ? s : min), sizes[0]);
    }
    return sizes.find((s) => s.type === 'u') ||
        sizes.reduce((max, s) => (s.size > max.size ? s : max), sizes[0]);
}
