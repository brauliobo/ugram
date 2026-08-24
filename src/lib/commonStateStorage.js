import { getCommonDatabaseState } from '@config/databases/state';
import { MOUNT_CLASS_TO } from '@config/debug';
import AppStorage from '@lib/storage';
import DeferredIsUsingPasscode from '@lib/passcode/deferredIsUsingPasscode';
class CommonStateStorage extends AppStorage {
    constructor() {
        super(getCommonDatabaseState(), 'session');
    }
}
const commonStateStorage = new CommonStateStorage();
commonStateStorage.get('settings', false).then((settings) => {
    var _a;
    DeferredIsUsingPasscode.resolveDeferred(((_a = settings === null || settings === void 0 ? void 0 : settings.passcode) === null || _a === void 0 ? void 0 : _a.enabled) || false);
});
MOUNT_CLASS_TO.commonStateStorage = commonStateStorage;
export default commonStateStorage;
