import attachListNavigation from '@helpers/dom/attachListNavigation';
import EventListenerBase from '@helpers/eventListenerBase';
import { IS_MOBILE } from '@environment/userAgent';
import appNavigationController from '@components/appNavigationController';
import SetTransition from '@components/singleTransition';
import safeAssign from '@helpers/object/safeAssign';
import liteMode from '@helpers/liteMode';
import { getMiddleware } from '@helpers/middleware';
export default class AutocompleteHelper extends EventListenerBase {
    constructor(options) {
        var _a;
        super(false);
        this.hidden = true;
        // * helpers in this set are allowed to remain visible alongside this one
        this.siblings = new Set();
        // * separate in-flight request cancellation from live DOM ownership
        this.requestVersion = 0;
        this.pendingMiddlewareHelper = undefined;
        this.activeMiddlewareHelper = undefined;
        this.onVisible = () => {
            var _a, _b;
            (_a = this.detach) === null || _a === void 0 ? void 0 : _a.call(this); // it can be so because 'visible' calls before animation's end
            const list = this.list;
            const {attach, detach, resetTarget} = attachListNavigation({
                list: ((_b = this.getNavigationList) === null || _b === void 0 ? void 0 : _b.call(this)) || list,
                type: this.listType,
                onSelect: this.onSelect,
                once: true,
                waitForKey: this.waitForKey
            });
            this.attach = attach;
            this.detach = detach;
            this.resetTarget = resetTarget;
            if(!IS_MOBILE && !this.navigationItem) {
                this.navigationItem = {
                    type: 'autocomplete-helper',
                    onPop: () => {
                        this.navigationItem = undefined;
                        this.toggle(true);
                    },
                    noBlurOnPop: true
                };
                appNavigationController.pushItem(this.navigationItem);
            }
        };
        this.onHidden = () => {
            const detach = this.detach;
            this.resetTarget = undefined;
            this.attach = undefined;
            this.detach = undefined;
            detach?.();
            this.list?.replaceChildren();
            if(this.navigationItem) {
                appNavigationController.removeItem(this.navigationItem);
                this.navigationItem = undefined;
            }
            this.destroyActiveMiddleware();
        };
        safeAssign(this, options);
        this.container = document.createElement('div');
        this.container.classList.add('autocomplete-helper', 'z-depth-1');
        options.appendTo.append(this.container);
        this.attachNavigation();
        (_a = this.controller) === null || _a === void 0 ? void 0 : _a.addHelper(this);
    }
    cancelPendingRequest() {
        ++this.requestVersion;
        this.pendingMiddlewareHelper?.destroy();
        this.pendingMiddlewareHelper = undefined;
    }
    destroyActiveMiddleware() {
        this.activeMiddlewareHelper?.destroy();
        this.activeMiddlewareHelper = undefined;
    }
    commitMiddleware(nextMiddlewareHelper = this.pendingMiddlewareHelper) {
        if(!nextMiddlewareHelper) {
            return;
        }
        if(this.pendingMiddlewareHelper === nextMiddlewareHelper) {
            this.pendingMiddlewareHelper = undefined;
        }
        const previous = this.activeMiddlewareHelper;
        this.activeMiddlewareHelper = nextMiddlewareHelper;
        if(previous && previous !== nextMiddlewareHelper) {
            previous.destroy();
        }
    }
    getMiddleware() {
        this.cancelPendingRequest();
        const version = this.requestVersion;
        const helper = this.pendingMiddlewareHelper = getMiddleware();
        return helper.get(() => this.requestVersion === version);
    }
    addSibling(other) {
        this.siblings.add(other);
        other.siblings.add(this);
    }
    toggleListNavigation(enabled) {
        var _a, _b;
        if(enabled) {
            (_a = this.attach) === null || _a === void 0 ? void 0 : _a.call(this);
        }
        else {
            (_b = this.detach) === null || _b === void 0 ? void 0 : _b.call(this);
        }
    }
    attachNavigation() {
        this.addEventListener('visible', this.onVisible);
        this.addEventListener('hidden', this.onHidden);
    }
    toggle(hide, fromController = false, skipAnimation) {
        var _a;
        if(hide === undefined) {
            hide = this.container.classList.contains('is-visible') && !this.container.classList.contains('backwards');
        }
        // * Cancel any in-flight suggestion load whenever we're hiding — including the
        // * early-return paths below (not yet initialized, or already hidden). Otherwise a
        // * slow request resolves later and shows the panel for input that was already
        // * cleared, since both of those paths used to skip request cancellation.
        if(hide) {
            this.cancelPendingRequest();
            if(this.init || this.hidden) {
                this.destroyActiveMiddleware();
            }
        }
        else if(this.pendingMiddlewareHelper) {
            this.commitMiddleware();
        }
        if(this.init) {
            return;
        }
        if(this.hidden === hide) {
            if(!hide) {
                this.dispatchEvent('visible'); // reset target and listener
            }
            return;
        }
        this.hidden = hide;
        if(!hide) {
            if(this.controller) {
                // * preserve self + siblings so a sibling that's still loading isn't killed by us showing
                const preserve = new Set([this]);
                this.siblings.forEach((sibling) => preserve.add(sibling));
                this.controller.hideOtherHelpers(preserve);
            }
            this.dispatchEvent('visible'); // fire it before so target will be set
        }
        else {
            if(this.navigationItem) {
                appNavigationController.removeItem(this.navigationItem);
                this.navigationItem = undefined;
            }
            if(!fromController && this.controller) {
                this.controller.hideOtherHelpers();
            }
            (_a = this.detach) === null || _a === void 0 ? void 0 : _a.call(this); // force detach here
        }
        const useRafs = this.controller || hide ? 0 : 2;
        if(hide) {
            this.dispatchEvent('hiding');
        }
        SetTransition({
            element: this.container,
            className: 'is-visible',
            forwards: !hide,
            duration: liteMode.isAvailable('animations') && !skipAnimation ? 300 : 0,
            onTransitionEnd: () => {
                this.hidden && this.dispatchEvent('hidden');
            },
            useRafs
        });
    }
}
