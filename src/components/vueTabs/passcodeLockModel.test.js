var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createPasscodeLockController, toggleShortcutKey } from '@components/vueTabs/passcodeLockModel';
function settingsAdapter(initial) {
    const settings = structuredClone(initial);
    return {
        getSnapshot: () => settings,
        set: (...path) => __awaiter(this, void 0, void 0, function* () {
            const value = path.pop();
            let target = settings;
            path.forEach((key) => target = target[key]);
            target.value = value;
        }),
        setPath: (path, value) => __awaiter(this, void 0, void 0, function* () {
            let target = settings;
            path.slice(0, -1).forEach((key) => target = target[key]);
            target[path[path.length - 1]] = value;
        }),
        subscribe: () => () => { }
    };
}
describe('passcode lock view models', () => {
    it('keeps the shortcut non-empty when its last modifier is toggled off', () => {
        expect(toggleShortcutKey(['Ctrl'], 'Ctrl', () => 0)).toEqual(['Alt']);
        expect(toggleShortcutKey(['Ctrl'], 'Alt')).toEqual(['Ctrl', 'Alt']);
    });
    it('loads and persists passcode settings through the app-settings adapter', () => __awaiter(void 0, void 0, void 0, function* () {
        const adapter = settingsAdapter({ passcode: {
                enabled: true,
                autoLockTimeoutMins: 5,
                lockShortcutEnabled: true,
                lockShortcut: ['Ctrl']
            } });
        const controller = createPasscodeLockController({
            managers: { appStateManager: { getState: () => __awaiter(void 0, void 0, void 0, function* () { return ({ settings: adapter.getSnapshot() }); }) } },
            settingsAdapter: adapter
        });
        yield controller.load();
        expect(controller.getState()).toMatchObject({
            status: 'ready',
            enabled: true,
            autoLockTimeoutMins: 5,
            lockShortcutEnabled: true,
            lockShortcut: ['Ctrl']
        });
        yield controller.setAutoLockTimeout(15);
        yield controller.setLockShortcutEnabled(false);
        expect(adapter.getSnapshot().passcode).toMatchObject({
            autoLockTimeoutMins: 15,
            lockShortcutEnabled: false
        });
        controller.dispose();
    }));
});
