import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import {ignoreRestrictionReasons as applyRestrictionReasons} from '@helpers/restrictions';
import {appState} from '@stores/appState';
import backend, {BACKEND_EVENTS} from '@backend';

const EMPTY_RESTRICTION_REASONS = [];

const equalArrays = (left, right) => {
  if(left === right) {
    return true;
  }

  return left.length === right.length && left.every((value, index) => value === right[index]);
};

const getContentSettingsValue = (state) => state.accountContentSettings?.value;

export function createContentSettingsStore(options) {
  const getState = options.getState;
  const subscribeToEvent = options.subscribeToEvent;
  const getContentSettings = options.getContentSettings;
  const updateRestrictionReasons = options.applyRestrictionReasons;
  const state = getState();
  let appConfig = state.appConfig || {};
  let contentSettings = getContentSettingsValue(state);
  let receivedAppConfig = false;
  let receivedContentSettings = false;

  const sensitiveEnabledSource = createObservableSnapshot(backend.model.privacy.isSensitiveEnabled(contentSettings));
  const sensitiveCanChangeSource = createObservableSnapshot(backend.model.privacy.canChangeSensitive(contentSettings));
  const needAgeVerificationSource = createObservableSnapshot(!!appConfig.need_age_video_verification);
  const ageVerifiedSource = createObservableSnapshot(!!state.ageVerification);
  const restrictionReasonsSource = createObservableSnapshot(
    appConfig.ignore_restriction_reasons || EMPTY_RESTRICTION_REASONS,
    {equals: equalArrays}
  );

  const sensitiveEnabled = createSnapshotAccessor(sensitiveEnabledSource);
  const sensitiveCanChange = createSnapshotAccessor(sensitiveCanChangeSource);
  const needAgeVerification = createSnapshotAccessor(needAgeVerificationSource);
  const ageVerified = createSnapshotAccessor(ageVerifiedSource);
  const ignoreRestrictionReasons = createSnapshotAccessor(restrictionReasonsSource);

  const sync = ({appConfig: nextAppConfig, contentSettings: nextContentSettings} = {}) => {
    const nextState = getState();
    if(nextAppConfig !== undefined) {
      appConfig = nextAppConfig;
      receivedAppConfig = true;
    }
    else if(!receivedAppConfig) {
      appConfig = nextState.appConfig || appConfig;
    }

    if(nextContentSettings !== undefined) {
      contentSettings = nextContentSettings;
      receivedContentSettings = true;
    }
    else if(!receivedContentSettings) {
      contentSettings = getContentSettingsValue(nextState) || contentSettings;
    }

    sensitiveEnabledSource.setSnapshot(backend.model.privacy.isSensitiveEnabled(contentSettings));
    sensitiveCanChangeSource.setSnapshot(backend.model.privacy.canChangeSensitive(contentSettings));
    needAgeVerificationSource.setSnapshot(!!appConfig.need_age_video_verification);
    ageVerifiedSource.setSnapshot(!!nextState.ageVerification);
    restrictionReasonsSource.setSnapshot(
      appConfig.ignore_restriction_reasons || EMPTY_RESTRICTION_REASONS
    );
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

  updateRestrictionReasons(restrictionReasonsSource.getSnapshot());
  const unsubscribeRestrictionReasons = restrictionReasonsSource.subscribe(updateRestrictionReasons);

  const onAppConfig = (nextAppConfig) => {
    sync({appConfig: nextAppConfig});
    void refresh();
  };
  const onUserAuth = () => {
    void refresh();
  };

  const unsubscribeAppConfig = subscribeToEvent('app_config', onAppConfig);
  const unsubscribeUserAuth = subscribeToEvent('user_auth', onUserAuth);

  return {
    sensitiveEnabled,
    sensitiveCanChange,
    needAgeVerification,
    ageVerified,
    ignoreRestrictionReasons,
    refresh,
    dispose() {
      unsubscribeRestrictionReasons();
      unsubscribeAppConfig();
      unsubscribeUserAuth();
    }
  };
}

const CONTENT_SETTINGS_EVENTS = {
  app_config: BACKEND_EVENTS.APP_CONFIG,
  user_auth: BACKEND_EVENTS.USER_AUTH
};

let contentSettingsInstance = null;

export function initContentSettingsBackendSync() {
  if(contentSettingsInstance) {
    return () => disposeContentSettingsBackendSync();
  }
  contentSettingsInstance = createContentSettingsStore({
    getState: () => appState,
    getContentSettings: () => backend.privacy.getContentSettings(),
    subscribeToEvent: (event, listener) => backend.events.on(CONTENT_SETTINGS_EVENTS[event] || event, listener),
    applyRestrictionReasons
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
