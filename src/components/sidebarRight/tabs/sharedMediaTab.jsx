var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { render } from 'solid-js/web';
import { SliderSuperTab } from '@components/slider';
import rootScope from '@lib/rootScope';
import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
import { PromiseCollector } from '@components/solidJsTabs/promiseCollector';
import { SuperTabProvider } from '@components/solidJsTabs/superTabProvider';
/**
 * sharedMedia is a stateful per-chat controller, not a payload-rendered tab: its
 * setPeer/fillProfileElements/etc. are called (sometimes synchronously, before
 * open) by chat.ts and others. So this thin class owns the public API + state and
 * bridges to the heavy, dynamically-imported (HMR) Solid component which attaches
 * `_impl` and builds the UI. The only sync-critical op (setQuery) is deferred to
 * the first render; everything else either runs immediately once `_impl` exists
 * or awaits the render.
 */
export default class AppSharedMediaTab extends SliderSuperTab {
    _render() {
        if (this._renderPromise)
            return this._renderPromise;
        const div = document.createElement('div');
        return this._renderPromise = (() => __awaiter(this, void 0, void 0, function* () {
            const { default: Component } = yield import('./sharedMedia');
            const promiseCollectorHelper = PromiseCollector.createHelper();
            this._dispose = render(() => (<SolidJSHotReloadGuardProvider>
          <PromiseCollector onCollect={promiseCollectorHelper.onCollect}>
            <SuperTabProvider self={this}>
              <Component />
            </SuperTabProvider>
          </PromiseCollector>
        </SolidJSHotReloadGuardProvider>), div);
            this.scrollable.append(div);
            yield promiseCollectorHelper.await();
        }))();
    }
    init() {
        return this._render();
    }
    setPeer(peerId, threadId) {
        var _a;
        if (this.peerId === peerId && this.threadId === threadId)
            return false;
        this.peerId = peerId;
        this.threadId = threadId;
        (_a = this.noProfile) !== null && _a !== void 0 ? _a : (this.noProfile = peerId === rootScope.myId);
        this.peerChanged = true;
        if (this._impl) {
            this._impl.setQuery();
        }
        else {
            this._render().then(() => this._impl.setQuery());
        }
        return true;
    }
    fillProfileElements() {
        if (this._impl)
            return this._impl.fillProfileElements();
        return this._render().then(() => this._impl.fillProfileElements());
    }
    loadSidebarMedia(single, justLoad) {
        if (this._impl)
            return this._impl.loadSidebarMedia(single, justLoad);
        return this._render().then(() => this._impl.loadSidebarMedia(single, justLoad));
    }
    setSearchTab(type) {
        if (this._impl)
            return this._impl.setSearchTab(type);
        this._render().then(() => this._impl.setSearchTab(type));
    }
    setLoadMutex(promise) {
        if (this._impl)
            return this._impl.setLoadMutex(promise);
        this._render().then(() => this._impl.setLoadMutex(promise));
    }
    onOpenAfterTimeout() {
        super.onOpenAfterTimeout();
        this.scrollable.onScroll();
    }
    onCloseAfterTimeout() {
        var _a, _b;
        super.onCloseAfterTimeout();
        if (this.destroyable) {
            (_a = this.searchSuper) === null || _a === void 0 ? void 0 : _a.destroy();
        }
        (_b = this._dispose) === null || _b === void 0 ? void 0 : _b.call(this);
    }
    destroy() {
        this.destroyable = true;
        this.onCloseAfterTimeout();
    }
    static open(slider, peerId, noProfile) {
        return __awaiter(this, void 0, void 0, function* () {
            const tab = slider.createTab(AppSharedMediaTab, true);
            tab.noProfile = noProfile;
            tab.isFirst = true;
            tab.setPeer(peerId);
            (yield tab.fillProfileElements())();
            yield tab.loadSidebarMedia(true);
            return tab.open();
        });
    }
}
