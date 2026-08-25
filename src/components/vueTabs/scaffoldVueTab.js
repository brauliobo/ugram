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
import { SliderSuperTab } from '@components/slider';
export function scaffoldVueTab({ title, getComponentModule, getComponentProps, onOpenAfterTimeout, onClose, onCloseAfterTimeout, vapor = true }) {
    return class extends SliderSuperTab {
        init(payload, overrideTitle) {
            return __awaiter(this, void 0, void 0, function* () {
                this.setTitle(overrideTitle || (typeof title === 'function' ? title(payload) : title));
                this.payload = payload;
                const host = document.createElement('div');
                host.className = 'vue-tab-host';
                host.dataset.vueTabHost = 'true';
                const { default: Component } = yield getComponentModule();
                const componentProps = yield (getComponentProps === null || getComponentProps === void 0 ? void 0 : getComponentProps.call(this, payload));
                const mountOptions = componentProps ? {
                    component: Component,
                    target: host,
                    props: componentProps
                } : {
                    component: Component,
                    target: host
                };
                this.mountHandle = mountVueRegion({
                    ...mountOptions,
                    mode: vapor ? VueRegionMode.PURE_VAPOR : VueRegionMode.VAPOR_WITH_VDOM
                });
                this.scrollable.append(host);
            });
        }
        onClose() {
            var _a;
            (_a = onClose === null || onClose === void 0 ? void 0 : onClose.call) === null || _a === void 0 ? void 0 : _a.call(onClose, this);
        }
        onCloseAfterTimeout() {
            var _a, _b;
            (_a = onCloseAfterTimeout === null || onCloseAfterTimeout === void 0 ? void 0 : onCloseAfterTimeout.call) === null || _a === void 0 ? void 0 : _a.call(onCloseAfterTimeout, this);
            (_b = this.mountHandle) === null || _b === void 0 ? void 0 : _b.unmount();
            this.mountHandle = undefined;
            super.onCloseAfterTimeout();
        }
        onOpenAfterTimeout() {
            var _a;
            (_a = onOpenAfterTimeout === null || onOpenAfterTimeout === void 0 ? void 0 : onOpenAfterTimeout.call) === null || _a === void 0 ? void 0 : _a.call(onOpenAfterTimeout, this);
        }
    };
}
