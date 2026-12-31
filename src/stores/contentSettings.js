import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import {ignoreRestrictionReasons as applyRestrictionReasons} from '@helpers/restrictions';
import rootScope from '@lib/rootScope';
import {appState} from '@stores/appState';
import backend from '@backend';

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

  const sensitiveEnabledSource = createObservableSnapshot(!!contentSettings?.pFlags.sensitive_enabled);
  const sensitiveCanChangeSource = createObservableSnapshot(!!contentSettings?.pFlags.sensitive_can_change);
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

    sensitiveEnabledSource.setSnapshot(!!contentSettings?.pFlags.sensitive_enabled);
    sensitiveCanChangeSource.setSnapshot(!!contentSettings?.pFlags.sensitive_can_change);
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

const contentSettings = createContentSettingsStore({
  getState: () => appState,
  getContentSettings: () => backend.privacy.getContentSettings(),
  subscribeToEvent: (event, listener) => {
    rootScope.addEventListener(event, listener);
    return () => rootScope.removeEventListener(event, listener);
  },
  applyRestrictionReasons
});

if(rootScope.myId) {
  void contentSettings.refresh();
}

export default function useContentSettings() {
  return contentSettings;
}
