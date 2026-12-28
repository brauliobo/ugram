import {appStateSource, getAppState, setAppState, setAppStateSilent} from '@stores/appStateSource';

const appState = getAppState();
const useAppState = () => [appState, setAppState];
const useAppConfig = () => appState.appConfig;
const useIsFrozen = () => !!useAppConfig()?.freeze_since_date;

export {
  appState,
  appStateSource,
  getAppState,
  setAppState,
  setAppStateSilent,
  useAppConfig,
  useAppState,
  useIsFrozen
};
