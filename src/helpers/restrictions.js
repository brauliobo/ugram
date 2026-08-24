const platforms = new Set([
    'all',
    'web',
    'webk'
]);
const ignore = new Set();
export function getRestrictionReason(reasons) {
    // return reasons[0];
    return reasons.find((reason) => platforms.has(reason.platform) && !ignore.has(reason.reason));
}
export function isSensitive(reasons) {
    if (ignore.has('sensitive'))
        return false;
    return reasons.some((reason) => reason.reason === 'sensitive' /* && platforms.has(reason.platform) */);
}
export function isRestricted(reasons) {
    return !!getRestrictionReason(reasons);
}
export function ignoreRestrictionReasons(reasons) {
    ignore.clear();
    reasons.forEach((reason) => {
        ignore.add(reason);
    });
}
