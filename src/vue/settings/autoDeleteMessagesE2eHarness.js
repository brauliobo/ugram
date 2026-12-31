var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {mountVueRegion, VueRegionMode} from '@/vue';
import AutoDeleteMessagesTab from '@components/vueTabs/AutoDeleteMessagesTab.vue';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';
function createHost(className) {
    const host = document.createElement('div');
    host.className = className;
    document.body.append(host);
    return host;
}
export function mountAutoDeleteMessagesE2E() {
    const host = createHost('auto-delete-messages-e2e-host');
    const header = createHost('auto-delete-messages-e2e-header');
    const savedPeriods = [];
    const onSavedPeriods = [];
    let closeCalls = 0;
    let destroyed = false;
    const mountHandle = {};
    const state = {
        savedPeriods,
        onSavedPeriods,
        closeCalls,
        destroyed,
        getSnapshot: () => {
            var _a;
            return ({
                optionCount: host.querySelectorAll('[data-testid="auto-delete-option"]').length,
                selectedValue: (_a = host.querySelector('[data-testid="auto-delete-option"][aria-checked="true"]')) === null || _a === void 0 ? void 0 : _a.dataset.value,
                saveVisible: !!header.querySelector('[data-testid="auto-delete-messages-save"]:not(.hide)'),
                popupCount: document.querySelectorAll('.popup.auto-delete-messages-custom-time-popup').length
            });
        },
        destroy() {
            var _a, _b;
            if (destroyed)
                return;
            destroyed = true;
            restoreBackend();
            (_a = mountHandle.value) === null || _a === void 0 ? void 0 : _a.unmount();
            (_b = document.querySelector('.popup.auto-delete-messages-custom-time-popup')) === null || _b === void 0 ? void 0 : _b.remove();
            host.remove();
            header.remove();
            delete window.__autoDeleteMessagesVueE2E;
            state.destroyed = true;
        }
    };
    const restoreBackend = patchE2eBackend({
        privacy: {
            setDefaultAutoDeletePeriod: async(period) => {
                savedPeriods.push(period);
                return true;
            }
        }
    });
    const tab = {
        header,
        close: () => {
            closeCalls++;
            state.closeCalls = closeCalls;
            return true;
        },
        setConfirmationGuard: () => { }
    };
    const payload = {
        period: 0,
        onSaved(period) {
            onSavedPeriods.push(period);
        }
    };
    mountHandle.value = mountVueRegion({
        component: AutoDeleteMessagesTab,
        target: host,
        mode: VueRegionMode.PURE_VAPOR,
        props: { tab, payload }
    });
    window.__autoDeleteMessagesVueE2E = state;
    return state;
}
