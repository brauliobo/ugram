import { mountVue } from '@/vue';
import PasscodeLockScreen from '@components/passcodeLock/PasscodeLockScreen.vue';
import LockButton from '@/vue/sidebar/LockButton.vue';
export function mountLockButtonE2E() {
    const listeners = new Set();
    const log = [];
    let enabled = true;
    let lockMount;
    let overlay;
    let settings = { passcode: {} };
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn-icon sidebar-lock-button';
    button.dataset.testid = 'sidebar-lock-button';
    document.body.append(button);
    const closeLockScreen = () => {
        lockMount === null || lockMount === void 0 ? void 0 : lockMount.unmount();
        lockMount = undefined;
        overlay === null || overlay === void 0 ? void 0 : overlay.remove();
        overlay = undefined;
    };
    const openLockScreen = () => {
        log.push('lock');
        overlay = document.createElement('div');
        overlay.className = 'passcode-lock-screen';
        document.body.append(overlay);
        lockMount = mountVue({
            component: PasscodeLockScreen,
            target: overlay,
            props: {
                actions: {
                    isMyPasscode: (value) => Promise.resolve(value === '2468'),
                    unlockWithPasscode: () => {
                        log.push('unlock');
                        return Promise.resolve();
                    }
                },
                apiManager: { invokeVoid: (method) => log.push(method) },
                backgroundThemeSource: {
                    getTheme: () => ({ name: 'day' }),
                    getThemeSettings: () => ({
                        wallpaper: { settings: { background_color: 0x7fa6c9 } }
                    })
                },
                getTotalAccounts: () => Promise.resolve(2),
                onUnlock: closeLockScreen,
                storage: {
                    get: () => Promise.resolve(settings),
                    set: (value) => {
                        settings = structuredClone(value.settings);
                        return Promise.resolve();
                    }
                }
            }
        });
    };
    const mount = mountVue({
        component: LockButton,
        target: button,
        props: {
            button,
            initialEnabled: true,
            onLock: openLockScreen,
            onVisibilityChange(value) {
                button.hidden = !value;
                button.classList.toggle('hide', !value);
                button.dataset.enabled = String(value);
            },
            stateAdapter: {
                getEnabled: () => Promise.resolve(enabled),
                subscribeEnabled(listener) {
                    listeners.add(listener);
                    return () => listeners.delete(listener);
                }
            }
        }
    });
    const state = {
        log,
        publishEnabled(value) {
            enabled = value;
            listeners.forEach((listener) => listener(value));
        },
        destroy() {
            closeLockScreen();
            mount.unmount();
            button.remove();
            delete window.__lockButtonVueE2E;
        }
    };
    window.__lockButtonVueE2E = state;
    return state;
}
