import {createPasscodeActions, type PasscodeActions} from '@lib/passcode/actions';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import {setAppSettings} from '@stores/appSettings';
import type {PasscodeActionsBridge} from '@components/vueTabs/passcodeLockModel';

export function createPasscodeActionsBridge(): PasscodeActionsBridge {
  const actions: PasscodeActions = createPasscodeActions({rootScope, apiManagerProxy, setAppSettings});
  return {
    ready: Promise.resolve(actions),
    dispose: () => {}
  };
}
