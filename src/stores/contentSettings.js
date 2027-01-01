import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import {appState} from '@stores/appState';
import backend, {BACKEND_EVENTS} from '@backend';

const getContentSettingsValue = (state) => state.accountContentSettings?.value;

export function createContentSettingsStore(options) {
  const getState = options.getState;
  const subscribeToEvent = options.subscribeToEvent;
  const getContentSettings = options.getContentSettings;
  const getAvailability = options.getAvailability;
  const state = getState();
  let contentSettings = getContentSettingsValue(state);
  let receivedContentSettings = false;

  const sensitiveEnabledSource = createObservableSnapshot(backend.model.privacy.isSensitiveEnabled(contentSettings));
  const sensitiveCanChangeSource = createObservableSnapshot(backend.model.privacy.canChangeSensitive(contentSettings));
  const needAgeVerificationSource = createObservableSnapshot(Boolean(getAvailability().ageVerification));
  const ageVerifiedSource = createObservableSnapshot(!!state.ageVerification);

  const sensitiveEnabled = createSnapshotAccessor(sensitiveEnabledSource);
  const sensitiveCanChange = createSnapshotAccessor(sensitiveCanChangeSource);
  const needAgeVerification = createSnapshotAccessor(needAgeVerificationSource);
  const ageVerified = createSnapshotAccessor(ageVerifiedSource);

  const sync = ({contentSettings: nextContentSettings} = {}) => {
    const nextState = getState();
    if(nextContentSettings !== undefined) {
      contentSettings = nextContentSettings;
      receivedContentSettings = true;
    } else if(!receivedContentSettings) {
      contentSettings = getContentSettingsValue(nextState) || contentSettings;
    }

    sensitiveEnabledSource.setSnapshot(backend.model.privacy.isSensitiveEnabled(contentSettings));
    sensitiveCanChangeSource.setSnapshot(backend.model.privacy.canChangeSensitive(contentSettings));
    needAgeVerificationSource.setSnapshot(Boolean(getAvailability().ageVerification));
    ageVerifiedSource.setSnapshot(!!nextState.ageVerification);
  };

  let refreshId = 0;
  const refresh = async() => {
    const requestedRefreshId = ++refreshId;
    const nextContentSettings = await getContentSettings();
    if(requestedRefreshId !== refreshId) {
      return false;
    }

    sync({contentSettings: nextContentSettings});
    return true;
  };

  const onSessionConfigUpdate = () => {
    const prevNeedAgeVerification = needAgeVerificationSource.getSnapshot();
    sync();
    if(needAgeVerificationSource.getSnapshot() !== prevNeedAgeVerification) {
      void refresh();
    }
  };
  const onUserAuth = () => {
    void refresh();
  };

  const unsubscribeSessionConfig = subscribeToEvent(BACKEND_EVENTS.SESSION_CONFIG_UPDATE, onSessionConfigUpdate);
  const unsubscribeUserAuth = subscribeToEvent(BACKEND_EVENTS.USER_AUTH, onUserAuth);

  return {
    sensitiveEnabled,
    sensitiveCanChange,
    needAgeVerification,
    ageVerified,
    refresh,
    dispose() {
      unsubscribeSessionConfig();
      unsubscribeUserAuth();
    }
  };
}

let contentSettingsInstance = null;

function initContentSettingsBackendSync() {
  if(contentSettingsInstance) {
    return () => disposeContentSettingsBackendSync();
  }
  contentSettingsInstance = createContentSettingsStore({
    getState: () => appState,
    getAvailability: () => backend.session.peekAvailability(),
    getContentSettings: () => backend.privacy.getContentSettings(),
    subscribeToEvent: (event, listener) => backend.events.on(event, listener)
  });
  if(backend.session.peekMyId()) {
    void contentSettingsInstance.refresh();
  }
  return () => disposeContentSettingsBackendSync();
}

export function disposeContentSettingsBackendSync() {
  contentSettingsInstance?.dispose();
  contentSettingsInstance = null;
}

export default function useContentSettings() {
  if(!contentSettingsInstance) {
    initContentSettingsBackendSync();
  }
  return contentSettingsInstance;
}
