import animationIntersector from '@components/animationIntersector';
import safePlay from '@helpers/dom/safePlay';
import {canPlayVideoNow, deferVideoPlayback} from '@helpers/idleSuspension';
import {createCustomFiller} from '@lib/richTextProcessor/wrapRichText';
import {CustomEmojiRendererElement} from '@lib/customEmoji/renderer';
import {syncSyncedPlayerPlayback} from '@lib/customEmoji/renderer/state';
export default class CustomEmojiElement extends HTMLElement {
    constructor() {
        super();
        this.paused = true;
        this.classList.add('custom-emoji');
    }
    get docId() {
        return this.dataset.docId;
    }
    set docId(docId) {
        this.dataset.docId = '' + docId;
    }
    static create(docId) {
        const element = new CustomEmojiElement();
        if (docId)
            element.docId = docId;
        return element;
    }
    get isConnected() {
        var _a, _b;
        return (_b = (_a = this.placeholder) === null || _a === void 0 ? void 0 : _a.isConnected) !== null && _b !== void 0 ? _b : super.isConnected;
    }
    connectedCallback() {
        // if(this.isConnected) {
        //   return;
        // }
        var _a;
        if (this.player) {
            animationIntersector.addAnimation({
                animation: this,
                group: this.renderer.animationGroup,
                observeElement: (_a = this.placeholder) !== null && _a !== void 0 ? _a : this,
                controlled: true,
                type: 'emoji'
            });
        }
        // this.connectedCallback = undefined;
    }
    disconnectedCallback() {
        var _a;
        if (this.isConnected) { // prepend on sibling can invoke disconnectedCallback
            return;
        }
        if ((_a = this.renderer) === null || _a === void 0 ? void 0 : _a.isSelectable) {
            this.clear();
            return;
        }
        if (!this.paused && !this.clean) {
            queueMicrotask(() => {
                if (!this.isConnected && !this.clean) {
                    this.pause();
                }
            });
        }
    }
    destroy() {
        this.clear();
    }
    clear(replaceChildren = true) {
        var _a, _b, _c;
        if (this.clean) {
            return;
        }
        // if(this.docId === '5399836826758290421') {
        //   console.log('clear', this, this.isConnected);
        // }
        this.clean = true;
        this.pause();
        const { syncedPlayer } = this;
        if (syncedPlayer) {
            syncedPlayer.pausedElements.delete(this);
            syncedPlayer.playingElements?.delete(this);
            syncSyncedPlayerPlayback(syncedPlayer);
        }
        (_a = this.middlewareHelper) === null || _a === void 0 ? void 0 : _a.clean();
        (_b = this.readyPromise) === null || _b === void 0 ? void 0 : _b.reject();
        if (this.renderer) {
            this.renderer.markOffsetsDirty?.();
            const elements = this.renderer.customEmojis.get(this.docId);
            if ((elements === null || elements === void 0 ? void 0 : elements.delete(this)) && !elements.size) {
                this.renderer.customEmojis.delete(this.docId);
                this.renderer.textColored.delete(elements);
                this.renderer.playersSynced.delete(elements);
            }
            if (replaceChildren) {
                if (this.renderer.isSelectable) {
                    this.replaceChildren(createCustomFiller(true));
                }
                else {
                    // otherwise https://bugs.chromium.org/p/chromium/issues/detail?id=1144736#c27 will happen
                    this.replaceChildren();
                }
            }
        }
        if (this.player) {
            animationIntersector.removeAnimationByPlayer(this);
        }
        (_c = CustomEmojiRendererElement.globalLazyLoadQueue) === null || _c === void 0 ? void 0 : _c.delete({ div: this });
        /* this.disconnectedCallback =  */ this.elements =
            this.renderer =
                this.player =
                    this.syncedPlayer =
                        undefined;
    }
    pause() {
        const videoPlayer = this.player instanceof HTMLVideoElement ? this.player : null;
        if (this.paused) {
            if (videoPlayer && !this.syncedPlayer && !videoPlayer.paused) {
                this.renderer && (this.renderer.lastPausedVideo = videoPlayer);
                videoPlayer.pause();
            }
            if (this.syncedPlayer) {
                this.syncedPlayer.playingElements?.delete(this);
                this.syncedPlayer.pausedElements.add(this);
                syncSyncedPlayerPlayback(this.syncedPlayer);
            }
            return;
        }
        this.paused = true;
        this.renderer?.markOffsetsDirty?.();
        if (videoPlayer && !this.syncedPlayer) {
            this.renderer.lastPausedVideo = videoPlayer;
            videoPlayer.pause();
        }
        if (this.syncedPlayer) {
            this.syncedPlayer.playingElements?.delete(this);
            this.syncedPlayer.pausedElements.add(this);
            syncSyncedPlayerPlayback(this.syncedPlayer);
        }
    }
    play() {
        var _a, _b;
        if (!this.paused) {
            return;
        }
        if (this.player instanceof HTMLVideoElement && !canPlayVideoNow(this.player)) {
            deferVideoPlayback(this.player);
            return;
        }
        this.paused = false;
        this.renderer?.markOffsetsDirty?.();
        if (this.player instanceof HTMLVideoElement) {
            this.player.currentTime = (_b = (_a = this.renderer.lastPausedVideo) === null || _a === void 0 ? void 0 : _a.currentTime) !== null && _b !== void 0 ? _b : this.player.currentTime;
            safePlay(this.player);
        }
        if (this.syncedPlayer) {
            this.syncedPlayer.pausedElements.delete(this);
            this.syncedPlayer.playingElements?.add(this);
            syncSyncedPlayerPlayback(this.syncedPlayer);
        }
    }
    remove() {
        super.remove();
        this.clear();
        // this.elements = this.renderer = this.player = undefined;
    }
    get autoplay() {
        return true;
    }
    get loop() {
        return true;
    }
}
customElements.define('custom-emoji-element', CustomEmojiElement);
