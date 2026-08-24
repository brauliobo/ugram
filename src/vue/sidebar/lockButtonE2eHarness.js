import { mountVue } from '@/vue';
import LockButton from '@/vue/sidebar/LockButton.vue';
export function mountLockButtonE2E() {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn-icon sidebar-lock-button';
    button.dataset.testid = 'sidebar-lock-button';
    document.body.append(button);
    let lockCount = 0;
    const mount = mountVue({
        component: LockButton,
        target: button,
        props: {
            button,
            onLock: () => {
                lockCount++;
                button.dataset.lockCount = String(lockCount);
            }
        }
    });
    const state = {
        destroy() {
            mount.unmount();
            button.remove();
            delete window.__lockButtonVueE2E;
        }
    };
    window.__lockButtonVueE2E = state;
    return state;
}
