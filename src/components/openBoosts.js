import PopupElement from '@components/popups';
import PopupBoost from '@components/popups/boost';
import backend from '@backend';
/**
 * Sends an admin to the Boosts tab — level progress plus the levers to raise it (boost link,
 * boosts via gifts) — and everyone else to the member-facing "give your boost" popup.
 * Every entry into boosting goes through here: the chat topbar's menu item, and the level
 * gates that offer boosting as the way past them.
 */
export default async function openBoosts({peerId, slider, reason}) {
        var _b, _c;
        if (!peerId.isUser() && backend.model.peer.canViewStats(backend.profile.peekFull(peerId))) {
            const { default: AppBoostsTab } = await import('@components/sidebarRight/tabs/boosts');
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
        PopupElement.createPopup(PopupBoost, peerId, reason);
}
