import { unwrap } from 'solid-js/store';
import { appSettings, setAppSettings } from '@stores/appSettings';
import rootScope from '@lib/rootScope';
import { subscribeToRootScopeEvent } from '@/vue/adapters/rootScope';
const defaultAppSettingsSource = {
    get: () => unwrap(appSettings),
    set: setAppSettings
};
export function createAppSettingsSnapshot(settings) {
    return structuredClone(settings);
}
export function createAppSettingsAdapter(source = defaultAppSettingsSource, eventSource = rootScope) {
    return {
        getSnapshot: () => createAppSettingsSnapshot(source.get()),
        set: source.set,
        setPath(path, value) {
            const set = source.set;
            return set(...path, value);
        },
        subscribe(listener, lifecycle) {
            return subscribeToRootScopeEvent('settings_updated', ({ key, value, settings }) => listener({
                key,
                value,
                settings: createAppSettingsSnapshot(settings)
            }), lifecycle, eventSource);
        }
    };
}
