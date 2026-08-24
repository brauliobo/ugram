export default function isWebFileLocation(location) {
    return location === null || location === void 0 ? void 0 : location._.includes('inputWebFile');
}
