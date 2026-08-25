var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
import PopupElement from '@components/popups';
import LogFiltersPopupContent from '@components/chat/logFiltersPopup/Content.vue';
import {mountVueRegion, VueRegionMode} from '@/vue';
export default class LogFiltersPopup extends PopupElement {
    constructor(_a) {
        var { onFinish } = _a, rest = __rest(_a, ["onFinish"]);
        super('log-filters-popup', {
            overlayClosable: true,
            closable: true,
            body: true,
            title: 'RecentActions'
        });
        this.mountHandle = mountVueRegion({
            component: LogFiltersPopupContent,
            mode: VueRegionMode.PURE_VAPOR,
            target: this.body,
            props: Object.assign(Object.assign({}, rest), { managers: this.managers, onFinish: (payload) => {
                onFinish(payload);
                this.hide();
            } })
        });
    }
    cleanup() {
        this.mountHandle?.unmount();
        super.cleanup();
    }
}
