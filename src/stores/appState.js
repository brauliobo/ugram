import {appStateSource, getAppState, setAppState, setAppStateSilent} from '@stores/appStateSource';
import {useIsFrozen} from '@stores/sessionConfig';

const appState = getAppState();
const useAppState = () => [appState, setAppState];

export {
  appState,
  appStateSource,
  getAppState,
  setAppState,
  setAppStateSilent,
  useAppState,
  useIsFrozen
};
