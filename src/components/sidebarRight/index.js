import appImManager, { APP_TABS } from '@lib/appImManager';
import {setAppSidebarRight} from '@components/sidebarRight/getAppSidebarRight';
import SidebarSlider from '@components/slider';
import mediaSizes, { ScreenSize } from '@helpers/mediaSizes';
import AppSharedMediaTab from '@components/sidebarRight/tabs/sharedMediaTab';
import { MOUNT_CLASS_TO } from '@config/debug';
import appNavigationController from '@components/appNavigationController';
import rootScope from '@lib/rootScope';
import { installColumnWidthsUpdater } from '@helpers/updateColumnWidths';
import installColumnResize from '@helpers/installColumnResize';
import animationIntersector from '@components/animationIntersector';
export const RIGHT_COLUMN_ACTIVE_CLASSNAME = 'is-right-column-shown';
export class AppSidebarRight extends SidebarSlider {
    // public rect: DOMRect;
    constructor() {
        super({
            sidebarEl: document.getElementById('column-right'),
            canHideFirst: true,
            navigationType: 'right'
        });
        this.sidebarEl.inert = !document.body.classList.contains(RIGHT_COLUMN_ACTIVE_CLASSNAME);
    }
    construct(managers) {
        this.managers = managers;
        mediaSizes.addEventListener('changeScreen', (from, to) => {
            if (to === ScreenSize.medium && from !== ScreenSize.mobile) {
                this.toggleSidebar(false);
            }
        });
        installColumnWidthsUpdater();
        installColumnResize({ columnEl: this.sidebarEl, side: 'right' });
    }
    createSharedMediaTab() {
        const tab = this.createTab(AppSharedMediaTab, false, true);
        tab.slider = this;
        // this.tabsContainer.prepend(tab.container);
        return tab;
    }
    replaceSharedMediaTab(tab) {
        const previousTab = this.sharedMediaTab;
        if (previousTab) {
            const idx = this.historyTabIds.indexOf(previousTab);
            if (this._selectTab.getFrom() === previousTab.container) {
                this._selectTab.setFrom(tab === null || tab === void 0 ? void 0 : tab.container);
            }
            if (tab) {
                if (idx !== -1) {
                    this.historyTabIds[idx] = tab;
                }
                const wasActive = previousTab.container.classList.contains('active');
                if (wasActive) {
                    tab.container.classList.add('active');
                }
                previousTab.container.replaceWith(tab.container);
            }
            else {
                if (idx !== -1) {
                    this.historyTabIds.splice(idx, 1);
                }
                previousTab.container.remove();
            }
        }
        else {
            this.tabsContainer.prepend(tab.container);
        }
        this.sharedMediaTab = tab;
    }
    onCloseTab(id, animate, isNavigation) {
        if (!this.historyTabIds.length) {
            this.toggleSidebar(false, animate);
        }
        super.onCloseTab(id, animate, isNavigation);
    }
    hide() {
        this.sidebarEl.inert = true;
        document.body.classList.remove(RIGHT_COLUMN_ACTIVE_CLASSNAME);
        appNavigationController.removeByType('right');
        // The column is hidden with a transform (stays mounted), so pause any video
        // avatars playing inside it — the IntersectionObserver won't catch the move.
        animationIntersector.toggleVideosUnder(this.sidebarEl, true);
        rootScope.dispatchEventSingle('right_sidebar_toggle', false);
    }
    toggleSidebar(enable, animate) {
        const active = document.body.classList.contains(RIGHT_COLUMN_ACTIVE_CLASSNAME);
        let willChange;
        if (enable !== undefined) {
            if (enable) {
                if (!active) {
                    willChange = true;
                }
            }
            else if (active) {
                willChange = true;
            }
        }
        else {
            willChange = true;
        }
        if (!willChange)
            return Promise.resolve();
        if (!active && !this.historyTabIds.length) {
            this.sharedMediaTab.open();
        }
        const animationPromise = appImManager.selectTab(active ? APP_TABS.CHAT : APP_TABS.PROFILE, animate);
        if (!enable)
            this.hide();
        else {
            document.body.classList.add(RIGHT_COLUMN_ACTIVE_CLASSNAME);
            this.sidebarEl.inert = false;
            if (!appNavigationController.findItemByType('right')) {
                this.pushNavigationItem(this.sharedMediaTab);
            }
            // Resume video avatars paused by a previous hide() (see toggleVideosUnder).
            animationIntersector.toggleVideosUnder(this.sidebarEl, false);
            rootScope.dispatchEventSingle('right_sidebar_toggle', true);
        }
        return animationPromise;
    }
}
const sidebarElement = document.getElementById('column-right');
const appSidebarRight = sidebarElement ? new AppSidebarRight() : undefined;
if(appSidebarRight) {
    setAppSidebarRight(appSidebarRight);
    MOUNT_CLASS_TO.appSidebarRight = appSidebarRight;
}
export default appSidebarRight;
