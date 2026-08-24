import {batch, createRoot} from 'solid-js';
import {createStore, reconcile} from 'solid-js/store';
import {appStateSource, setAppState, setAppStateSilent} from '@stores/appStateSource';

const [appState, setSolidAppState] = createRoot(() => createStore({}));

function syncAppState(snapshot, keys) {
  batch(() => keys.forEach((key) => setSolidAppState(key, reconcile(snapshot[key]))));
}

const initialSnapshot = appStateSource.getSnapshot();
syncAppState(initialSnapshot, Object.keys(initialSnapshot));
appStateSource.subscribe((snapshot, {keys}) => syncAppState(snapshot, keys));

const useAppState = () => [appState, setAppState];
const useAppConfig = () => appState.appConfig;
const useIsFrozen = () => !!useAppConfig().freeze_since_date;

export {appState, setAppState, setAppStateSilent, useAppConfig, useAppState, useIsFrozen};
