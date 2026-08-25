import {setAppSettings} from '@stores/appSettings';
import {useLockScreenHotReloadGuard} from '@lib/solidjs/hotReloadGuard';
import {createPasscodeActions} from '@lib/passcode/actions';

export function usePasscodeActions() {
  const {rootScope, apiManagerProxy} = useLockScreenHotReloadGuard();
  return createPasscodeActions({rootScope, apiManagerProxy, setAppSettings});
}
