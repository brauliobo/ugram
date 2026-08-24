import getProxiedManagers from '@lib/getProxiedManagers';
export function createManagerAccess(source = getProxiedManagers()) {
    return {
        get(name) {
            if (name === 'apiManager') {
                throw new Error('The UI manager adapter does not expose apiManager');
            }
            const manager = source[name];
            if (!manager) {
                throw new Error(`UI manager "${String(name)}" is unavailable`);
            }
            return manager;
        }
    };
}
export function getUiManager(name, source) {
    return createManagerAccess(source).get(name);
}
