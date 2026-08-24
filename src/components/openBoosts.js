var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PopupElement from '@components/popups';
import rootScope from '@lib/rootScope';
/**
 * Sends an admin to the Boosts tab — level progress plus the levers to raise it (boost link,
 * boosts via gifts) — and everyone else to the member-facing "give your boost" popup.
 * Every entry into boosting goes through here: the chat topbar's menu item, and the level
 * gates that offer boosting as the way past them.
 */
export default function openBoosts(_a) {
    return __awaiter(this, arguments, void 0, function* ({ peerId, slider, reason }) {
        var _b, _c;
        if (yield rootScope.managers.appProfileManager.canViewStatistics(peerId)) {
            const { default: AppBoostsTab } = yield import('@components/sidebarRight/tabs/boosts');
            // whatever sent the user here stays reachable with the tab open, so repeated taps must
            // not stack copies of it
            const current = slider.getHistory().slice(-1)[0];
            if (!(current instanceof AppBoostsTab && current.peerId === peerId)) {
                slider.createTab(AppBoostsTab).open(peerId);
            }
            // the entry may sit outside the sidebar — the chat topbar's does — so it has to be
            // revealed; the left sidebar is where the user already is and has nothing to toggle
            (_c = (_b = slider).toggleSidebar) === null || _c === void 0 ? void 0 : _c.call(_b, true);
            return;
        }
        const { default: PopupBoost } = yield import('@components/popups/boost');
        PopupElement.createPopup(PopupBoost, peerId, reason);
    });
}
