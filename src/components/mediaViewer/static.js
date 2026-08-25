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
import EmptyListLoader from '@helpers/emptyListLoader';
import mediaSizes from '@helpers/mediaSizes';
import appImManager from '@lib/appImManager';
import AppMediaViewerBase from '@components/mediaViewer/base';
import appSidebarRight from '@components/sidebarRight';
import AppSharedMediaTab from '@components/sidebarRight/tabs/sharedMediaTab';
import appDownloadManager from '@lib/appDownloadManager';
import { wrapAsyncClickHandler } from '@helpers/wrapAsyncClickHandler';
import showForwardPopup from '@components/popups/forward';
import { attachClickEvent } from '@helpers/dom/clickEvent';
export default class AppMediaViewerStatic extends AppMediaViewerBase {
    constructor() {
        super(new EmptyListLoader, ['forward']);
        this.onPrevClick = (target) => {
            this.openMedia(Object.assign(Object.assign({}, target), { fromRight: -1 }));
        };
        this.onNextClick = (target) => {
            this.openMedia(Object.assign(Object.assign({}, target), { fromRight: 1 }));
        };
        this.onForwardClick = () => {
            const target = this.target;
            if (target.mid) {
                showForwardPopup({
                    [target.peerId]: [target.mid]
                }, undefined, undefined, () => {
                    return this.close();
                });
            }
        };
        this.onAuthorClick = async(e) => {
            await this.close(e);
            if (mediaSizes.isMobile) {
                const tab = appSidebarRight.getTab(AppSharedMediaTab);
                if (tab) {
                    tab.close();
                }
            }
            appImManager.setInnerPeer({
                peerId: this.target.peerId
            });
        };
        this.onDownloadClick = wrapAsyncClickHandler(async() => {
            await appDownloadManager.downloadToDisc({ media: this.target.media, queueId: appImManager.chat.bubbles.lazyLoadQueue.queueId });
        });
        const buttons = [
            {
                icon: 'forward',
                text: 'Forward',
                onClick: this.onForwardClick
            }, {
                icon: 'download',
                text: 'MediaViewer.Context.Download',
                onClick: this.onDownloadClick
            }
        ];
        this.setBtnMenuToggle(buttons);
        this.setListeners();
    }
    setListeners() {
        super.setListeners();
        attachClickEvent(this.buttons.forward, this.onForwardClick);
    }
    openMedia(_a) {
        var { allTargets, index } = _a, rest = __rest(_a, ["allTargets", "index"]);
        const prevTargets = index !== undefined && allTargets ? allTargets.slice(0, index) : undefined;
        const nextTargets = index !== undefined && allTargets ? allTargets.slice(index + 1) : undefined;
        console.log('my-debug rest', rest);
        this._openMedia(Object.assign({ prevTargets,
            nextTargets, target: rest.element }, rest));
        Object.assign(this.target, {
            media: rest.media,
            element: rest.element,
            fromId: rest.fromId,
            timestamp: rest.timestamp,
            peerId: rest.peerId,
            mid: rest.mid
        });
    }
}
