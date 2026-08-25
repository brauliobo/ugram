import { createPasscodeActions } from '@lib/passcode/actions';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import { setAppSettings } from '@helpers/solid/appSettings';
export function createPasscodeActionsBridge() {
    const actions = createPasscodeActions({ rootScope, apiManagerProxy, setAppSettings });
    return {
        ready: Promise.resolve(actions),
        dispose: () => { }
    };
}
