import { createRoot } from 'solid-js';
import { createStore, reconcile, unwrap } from 'solid-js/store';
import rootScope from '@lib/rootScope';
const [appState, _setAppState] = createRoot(() => createStore({}));
const setAppState = (...args) => {
    const key = args[0];
    // @ts-ignore
    _setAppState(...args);
    // @ts-ignore
    return rootScope.managers.appStateManager.setByKey(key, unwrap(appState[key]));
};
const setAppStateSilent = (key, value) => {
    if (typeof (key) === 'object') {
        _setAppState(key);
        return;
    }
    _setAppState(key, reconcile(value));
};
const useAppState = () => [appState, setAppState];
const useAppConfig = () => appState.appConfig;
const useIsFrozen = () => !!useAppConfig().freeze_since_date;
export { appState, useAppState, setAppState, setAppStateSilent, useAppConfig, useIsFrozen };
