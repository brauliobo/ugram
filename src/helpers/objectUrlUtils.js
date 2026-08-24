export function reconcileObjectURLCacheValue(current, next) {
    if (next) {
        Object.assign(current, next);
    }
    else {
        current.url = '';
        if ('downloaded' in current) {
            current.downloaded = 0;
        }
    }
    return current;
}
export function isObjectURL(url) {
    return url === null || url === void 0 ? void 0 : url.startsWith('blob:');
}
export function makeObjectUrlOwner(namespace, ...parts) {
    return `${namespace}:${JSON.stringify(parts)}`;
}
export function parseObjectUrlOwner(owner) {
    const separatorIndex = owner.indexOf(':');
    if (separatorIndex === -1) {
        return;
    }
    try {
        return {
            namespace: owner.slice(0, separatorIndex),
            parts: JSON.parse(owner.slice(separatorIndex + 1))
        };
    }
    catch (_a) {
        return;
    }
}
