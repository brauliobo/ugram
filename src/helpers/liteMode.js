import {MOUNT_CLASS_TO} from '@config/debug';
import {useAppSettings} from '@helpers/solid/appSettings';
export class LiteMode {
    isEnabled() {
        var _a;
        const [appSettings] = useAppSettings();
        return !!((_a = appSettings.liteMode) === null || _a === void 0 ? void 0 : _a.all);
    }
    isAvailable(key) {
        const [appSettings] = useAppSettings();
        return !!(appSettings.liteMode && !appSettings.liteMode.all && !appSettings.liteMode[key]);
    }
}
const liteMode = new LiteMode();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.liteMode = liteMode);
export default liteMode;
