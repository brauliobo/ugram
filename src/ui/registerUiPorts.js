import backend from '@backend';
import appNavigationController from '@components/appNavigationController';
import getCallAudioAsset from '@components/call/getAudioAsset';
import getGroupCallAudioAsset from '@components/groupCall/getAudioAsset';
import {createPttController} from '@components/groupCall/pttController';
import PasscodeLockScreenController from '@components/passcodeLock/passcodeLockScreenController';
import {rendererSpellcheckManager} from '@/ugram/spellcheck/rendererSpellcheck';
import {
  registerCallAudioAssetPort,
  registerCallDevicePreferencesPort,
  registerGroupCallAudioAssetPort,
  registerPttControllerPort
} from '@lib/calls/ports';
import notifications from '@/ui/notifications';
import {registerLockScreenPort, registerNavigationPort, registerNotificationPort} from '@lib/uiHostPort';
import userPreferences from '@lib/userPreferences';
import {registerUserPreferencesPort} from '@lib/userPreferencesPort';
import {initLangPackBackendSync} from '@lib/langPack';
import {appSettings, initAppSettingsBackendSync, setAppSettings} from '@stores/appSettings';
import {initAppStateBackendSync} from '@stores/appStateSource';
import {initCommunitiesBackendSync} from '@stores/communities';
import {initDialogsBackendSync} from '@stores/dialogs';
import {initHistoryStoragesBackendSync} from '@stores/historyStorages';
import {initPeersBackendSync} from '@stores/peers';
import {initPremiumBackendSync} from '@stores/premium';
import {initSessionConfigBackendSync} from '@stores/sessionConfig';

let registered = false;
let unregisters = [];

export function registerUiPorts() {
  if(registered) {
    throw new Error('UI ports are already registered');
  }
  registered = true;
  rendererSpellcheckManager.setPrefs(userPreferences);
  unregisters = [
    registerNotificationPort(notifications),
    registerNavigationPort({
      reload: (url) => appNavigationController.reload(url),
      overrideHash: (hash) => appNavigationController.overrideHash(hash),
      navigateToUrl: (url) => appNavigationController.navigateToUrl(url)
    }),
    registerLockScreenPort({
      lock: (...args) => PasscodeLockScreenController.lock(...args),
      unlock: (...args) => PasscodeLockScreenController.unlock(...args)
    }),
    registerUserPreferencesPort(userPreferences),
    registerCallDevicePreferencesPort({
      getPrefs: () => appSettings.callDevices || {},
      clearStaleDevice: (kind) => {
        if(appSettings.callDevices?.[kind]) {
          setAppSettings('callDevices', kind, '');
        }
      }
    }),
    registerCallAudioAssetPort(getCallAudioAsset),
    registerGroupCallAudioAssetPort(getGroupCallAudioAsset),
    registerPttControllerPort(createPttController),
    initAppSettingsBackendSync(),
    initAppStateBackendSync(),
    initPeersBackendSync(),
    initDialogsBackendSync(),
    ...(backend.supports('communities') ? [initCommunitiesBackendSync()] : []),
    initHistoryStoragesBackendSync(),
    ...(backend.supports('session.premium') ? [initPremiumBackendSync()] : []),
    initSessionConfigBackendSync(),
    initLangPackBackendSync()
  ];
  return () => unregisterUiPorts();
}

function unregisterUiPorts() {
  if(!registered) {
    return;
  }
  registered = false;
  const toRun = unregisters;
  unregisters = [];
  for(const unregister of toRun) {
    unregister();
  }
  rendererSpellcheckManager.setPrefs(null);
}
