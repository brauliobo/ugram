import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import {createPasscodeActions} from '@lib/passcode/actions';
import {setAppSettings} from '@stores/appSettings';

export function createPasscodeLockScreenActions(overrides = {}) {
  return createPasscodeActions({
    apiManagerProxy: overrides.apiManagerProxy || apiManagerProxy,
    rootScope: overrides.rootScope || rootScope,
    setAppSettings: overrides.setAppSettings || setAppSettings
  });
}
