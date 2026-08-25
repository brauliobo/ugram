import {afterEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import {mountVueRegion, VueRegionMode} from '@/vue';
import NewAuthorization from '@components/sidebarLeft/NewAuthorization.vue';

vi.mock('@components/sidebarLeft/newAuthorizationController', () => ({
    formatAuthorizationOrigin: (authorization) => [authorization.device, authorization.location].filter(Boolean).join(', ')
}));

vi.mock('@lib/langPack', () => {
    const strings = {
        UnconfirmedAuthTitle: 'Someone just got access to your messages!',
        UnconfirmedAuthSingle: 'We detected a new login to your account from %s. Is it you?',
        UnconfirmedAuthConfirm: 'Yes, it’s me',
        UnconfirmedAuthDeny: 'No, it’s not me!'
    };
    return {
        default: {
            format(key, _plain, args = []) {
                let index = 0;
                return (strings[key] || key).replace(/%s/g, () => `${args[index++] || ''}`);
            }
        }
    };
});

const authorization = {
    device: 'Safari on iPhone',
    hash: 42,
    location: 'Dubai, UAE'
};
const mounted = new Set();

function createController({collapsed = false, total = 1, processing = false} = {}) {
    let snapshot = {authorization, collapsed, processing, total};
    const listeners = new Set();
    const controller = {
        getAuthorizationAccessibleLabel: vi.fn(() => 'Safari on iPhone, Dubai, UAE'),
        getSnapshot: () => snapshot,
        perform: vi.fn(),
        showActions: vi.fn(),
        subscribe: vi.fn((listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        })
    };
    return {
        controller,
        publish(next) {
            snapshot = {...snapshot, ...next};
            listeners.forEach((listener) => listener(snapshot));
        }
    };
}

function mountAuthorization(options) {
    const host = document.createElement('div');
    document.body.append(host);
    const state = createController(options);
    const mount = mountVueRegion({
        component: NewAuthorization,
        mode: VueRegionMode.PURE_VAPOR,
        props: {controller: state.controller},
        target: host
    });
    const handle = {...state, host, mount};
    mounted.add(handle);
    return handle;
}

afterEach(() => {
    mounted.forEach(({mount}) => mount.unmount());
    mounted.clear();
    document.body.replaceChildren();
});

describe('new authorization notice', () => {
    it('renders the expanded notice and delegates confirmation', () => {
        const state = mountAuthorization({total: 2});
        const notice = state.host.querySelector('[role="alert"]');

        expect(notice).toBeTruthy();
        expect(notice.getAttribute('aria-live')).toBe('assertive');
        expect(notice.textContent).toContain('1/2 Someone just got access');
        expect(state.host.querySelector('button.hover-primary-effect')).toBeTruthy();
        expect(state.host.querySelector('button.hover-danger-effect')).toBeTruthy();

        state.host.querySelector('button.hover-primary-effect').click();
        expect(state.controller.perform).toHaveBeenCalledWith('confirm');
    });

    it('renders a labelled action button when the sidebar is collapsed', () => {
        const state = mountAuthorization({collapsed: true});
        const button = state.host.querySelector('button[aria-label]');

        expect(button).toBeTruthy();
        expect(button.type).toBe('button');
        expect(button.getAttribute('aria-label')).toContain('Safari on iPhone, Dubai, UAE');
        button.click();
        expect(state.controller.showActions).toHaveBeenCalledOnce();
    });

    it('reacts to controller snapshots and disables actions while processing', async() => {
        const state = mountAuthorization();
        state.publish({processing: true});
        await nextTick();

        expect(state.host.querySelectorAll('button:disabled')).toHaveLength(2);
        state.publish({authorization: undefined});
        await nextTick();
        expect(state.host.querySelector('[role="alert"]')).toBeNull();
    });
});
