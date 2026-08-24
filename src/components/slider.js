var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import TransitionSlider from '@components/transition';
import appNavigationController from '@components/appNavigationController';
import SliderSuperTab from '@components/sliderTab';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import safeAssign from '@helpers/object/safeAssign';
import { getMiddleware } from '@helpers/middleware';
const TRANSITION_TIME = 250;
export { SliderSuperTab };
export default class SidebarSlider {
    constructor(options) {
        var _a;
        this.historyTabIds = []; // * key is any, since right sidebar is ugly nowz
        this.canHideFirst = false;
        this.onCloseBtnClick = () => {
            var _a;
            const item = appNavigationController.findItemByType(this.navigationType);
            if (item) {
                appNavigationController.back(this.navigationType);
                (_a = this.onTabsCountChange) === null || _a === void 0 ? void 0 : _a.call(this);
            }
            else if (this.historyTabIds.length) {
                this.closeTab(this.historyTabIds[this.historyTabIds.length - 1]);
            }
            // this.closeTab();
        };
        this.closeTab = (id, animate, isNavigation) => {
            if (id !== undefined && this.historyTabIds[this.historyTabIds.length - 1] !== id) {
                this.removeTabFromHistory(id);
                return false;
            }
            // console.log('sidebar-close-button click:', this.historyTabIDs);
            const closingId = this.historyTabIds.pop(); // pop current
            this.onCloseTab(closingId, animate, isNavigation);
            const tab = this.historyTabIds[this.historyTabIds.length - 1];
            this._selectTab(tab !== undefined ? (tab instanceof SliderSuperTab ? tab.container : tab) : (this.canHideFirst ? -1 : 0), animate);
            return true;
        };
        safeAssign(this, options);
        (_a = this.tabs) !== null && _a !== void 0 ? _a : (this.tabs = new Map());
        this.tabsContainer = this.sidebarEl.querySelector('.sidebar-slider');
        this._selectTab = TransitionSlider({
            content: this.tabsContainer,
            type: 'navigation',
            transitionTime: TRANSITION_TIME
        });
        if (!this.canHideFirst) {
            this._selectTab(0);
        }
        this.middlewareHelper = getMiddleware();
        // Array.from(this.sidebarEl.querySelectorAll('.sidebar-close-button') as any as HTMLElement[]).forEach((el) => {
        //   attachClickEvent(el, this.onCloseBtnClick);
        // });
    }
    getMiddleware() {
        return this.middlewareHelper.get();
    }
    pushNavigationItem(tab) {
        var _a;
        const navigationItem = {
            type: this.navigationType,
            onPop: (canAnimate) => {
                var _a;
                if (tab.isConfirmationNeededOnClose) {
                    const result = tab.isConfirmationNeededOnClose();
                    if (result) {
                        Promise.resolve(result).then(() => {
                            var _a;
                            appNavigationController.removeItem(navigationItem);
                            (_a = this.onTabsCountChange) === null || _a === void 0 ? void 0 : _a.call(this);
                            this.closeTab(undefined, undefined, true);
                        }, () => { });
                        return false;
                    }
                }
                this.closeTab(undefined, canAnimate, true);
                (_a = this.onTabsCountChange) === null || _a === void 0 ? void 0 : _a.call(this);
                return true;
            }
        };
        // if(!this.canHideFirst || this.historyTabIds.length) {
        appNavigationController.pushItem(navigationItem);
        (_a = this.onTabsCountChange) === null || _a === void 0 ? void 0 : _a.call(this);
        // }
    }
    selectTab(id) {
        return __awaiter(this, void 0, void 0, function* () {
            /* if(id instanceof SliderSuperTab) {
              id = id.id;
            } */
            var _a;
            if (this.historyTabIds[this.historyTabIds.length - 1] === id) {
                return false;
            }
            const tab = id instanceof SliderSuperTab ? id : this.tabs.get(id);
            this.onOpenTab && (yield this.onOpenTab());
            if (tab) {
                // @ts-ignore
                (_a = tab.onOpen) === null || _a === void 0 ? void 0 : _a.call(tab);
                // @ts-ignore
                if (tab.onOpenAfterTimeout) {
                    setTimeout(() => {
                        // @ts-ignore
                        tab.onOpenAfterTimeout();
                    }, TRANSITION_TIME);
                }
            }
            this.pushNavigationItem(tab);
            this.historyTabIds.push(id);
            this._selectTab(id instanceof SliderSuperTab ? id.container : id);
            return true;
        });
    }
    removeTabFromHistory(id) {
        indexOfAndSplice(this.historyTabIds, id);
        this.onCloseTab(id, undefined);
    }
    closeAllTabs() {
        const hasTabs = this.hasTabsInNavigation();
        for (let i = this.historyTabIds.length - 1; i >= 0; --i) {
            const tabId = this.historyTabIds[i];
            const tab = tabId instanceof SliderSuperTab ? tabId : this.tabs.get(tabId);
            tab.close();
        }
        return hasTabs;
    }
    closeTabsNaturallyUntil(target) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            while (this.historyTabIds.length &&
                this.historyTabIds[this.historyTabIds.length - 1] !== target) {
                const tabId = this.historyTabIds[this.historyTabIds.length - 1];
                const tab = tabId instanceof SliderSuperTab ? tabId : this.tabs.get(tabId);
                const confirmation = (_a = tab === null || tab === void 0 ? void 0 : tab.isConfirmationNeededOnClose) === null || _a === void 0 ? void 0 : _a.call(tab);
                if (confirmation) {
                    const confirmed = yield Promise.resolve(confirmation).then(() => true, () => false);
                    if (!confirmed) {
                        return false;
                    }
                    // The stack may have shifted while the popup was open; re-evaluate.
                    if (this.historyTabIds[this.historyTabIds.length - 1] !== tabId) {
                        continue;
                    }
                }
                this.closeTab(tabId, undefined, false);
            }
            return !target || this.historyTabIds.includes(target);
        });
    }
    // Close the open tabs from the top of the stack down, the same way the back
    // arrow does — each tab that needs confirmation (isConfirmationNeededOnClose)
    // gets to show its popup. If the user declines (the confirmation rejects),
    // stop and return false; the declined tab and everything beneath it stay open.
    // Unlike closeAllTabs, which force-closes every tab and ignores confirmation.
    closeAllTabsNaturally() {
        return this.closeTabsNaturallyUntil();
    }
    closeTabsUntilTab(target) {
        if (!this.historyTabIds.includes(target)) {
            return Promise.resolve(false);
        }
        return this.closeTabsNaturallyUntil(target);
    }
    sliceTabsUntilTab(tabConstructor, preserveTab) {
        for (let i = this.historyTabIds.length - 1; i >= 0; --i) {
            const tab = this.historyTabIds[i];
            if (tab === preserveTab)
                continue;
            else if (tab instanceof tabConstructor) {
                break;
            }
            this.removeTabFromHistory(tab);
            // appNavigationController.removeByType(this.navigationType, true);
        }
    }
    getTab(tabConstructor) {
        return this.historyTabIds.find((t) => t instanceof tabConstructor);
    }
    getHistory() {
        return this.historyTabIds;
    }
    isTabExists(tabConstructor) {
        return !!this.getTab(tabConstructor);
    }
    onCloseTab(id, animate, isNavigation) {
        var _a, _b;
        if (!isNavigation) {
            appNavigationController.removeByType(this.navigationType, true);
            (_a = this.onTabsCountChange) === null || _a === void 0 ? void 0 : _a.call(this);
        }
        const tab = id instanceof SliderSuperTab ? id : this.tabs.get(id);
        if (tab) {
            try {
                // @ts-ignore
                (_b = tab.onClose) === null || _b === void 0 ? void 0 : _b.call(tab);
            }
            catch (err) {
                console.error('tab onClose error', tab);
            }
            // @ts-ignore
            if (tab.onCloseAfterTimeout) {
                setTimeout(() => {
                    // @ts-ignore
                    tab.onCloseAfterTimeout();
                }, TRANSITION_TIME + 30);
            }
        }
    }
    addTab(tab) {
        if (!tab.container.parentElement) {
            this.tabsContainer.append(tab.container);
            if (tab.closeBtn) {
                tab.closeBtn.addEventListener('click', this.onCloseBtnClick);
            }
        }
    }
    deleteTab(tab) {
        this.tabs.delete(tab);
    }
    createTab(ctor, destroyable = true, doNotAppend) {
        if (ctor.noSame &&
            this.historyTabIds[this.historyTabIds.length - 1] instanceof ctor) {
            return this.historyTabIds[this.historyTabIds.length - 1];
        }
        const tab = new ctor(doNotAppend ? undefined : this, destroyable);
        tab.managers = this.managers;
        return tab;
    }
    hasTabsInNavigation() {
        return !!appNavigationController.findItemByType(this.navigationType);
    }
}
