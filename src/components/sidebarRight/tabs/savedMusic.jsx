var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { render } from 'solid-js/web';
import { SliderSuperTab } from '@components/slider';
import { i18n } from '@lib/langPack';
import wrapDocument from '@components/wrappers/document';
import LazyLoadQueue from '@components/lazyLoadQueue';
import appMediaPlaybackController from '@components/appMediaPlaybackController';
import ListLoader from '@helpers/listLoader';
import rootScope from '@lib/rootScope';
import { PreloaderTsx } from '@components/putPreloader';
import createContextMenu from '@helpers/dom/createContextMenu';
import appDownloadManager from '@lib/appDownloadManager';
import showForwardPopup from '@components/popups/forward';
import styles from '@components/sidebarRight/tabs/savedMusic.module.scss';
import createMiddleware from '@helpers/solid/createMiddleware';
function createFakeMessage(doc, peerId, mid) {
    return __awaiter(this, void 0, void 0, function* () {
        return {
            _: 'message',
            id: mid,
            mid: mid,
            peer_id: yield rootScope.managers.appPeersManager.getOutputPeer(peerId),
            peerId: peerId,
            fromId: peerId,
            date: doc.date,
            message: '',
            pFlags: {
                local: true,
                fakeForSavedMusic: true
            },
            media: {
                _: 'messageMediaDocument',
                document: doc,
                pFlags: {}
            }
        };
    });
}
function SavedMusicContent(props) {
    const [loadedFirst, setLoadedFirst] = createSignal(false);
    const [loaded, setLoaded] = createSignal(false);
    let listEl;
    let docCount = 0;
    const lazyLoadQueue = new LazyLoadQueue();
    onCleanup(() => lazyLoadQueue.clear());
    const savedMusicLoader = new SavedMusicListLoader(props.peerId);
    const loaderFactory = (options) => {
        savedMusicLoader.setOptions(options);
        return savedMusicLoader;
    };
    const middleware = createMiddleware().get();
    let renderPromise = Promise.resolve();
    savedMusicLoader.onNewDocs = (docs) => {
        docCount += docs.length;
        renderPromise = renderPromise.then(() => __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c;
            const playingDetails = appMediaPlaybackController.getPlayingDetails();
            const playingDocId = (_a = playingDetails === null || playingDetails === void 0 ? void 0 : playingDetails.doc) === null || _a === void 0 ? void 0 : _a.id;
            const elements = yield Promise.all(docs.map((doc) => __awaiter(this, void 0, void 0, function* () {
                const message = yield createFakeMessage(doc, props.peerId, savedMusicLoader.getFakeMid(doc.id));
                const div = yield wrapDocument(Object.assign({ message,
                    middleware, fontWeight: 400, voiceAsMusic: true, lazyLoadQueue, autoDownloadSize: 0, getSize: () => 320 }, (playingDocId === doc.id && playingDetails.media && playingDetails.isSavedMusic ? { globalMedia: playingDetails.media } : {})));
                div.classList.add('audio-48', 'search-super-item');
                div.listLoaderFactory = loaderFactory;
                return div;
            })));
            for (const el of elements) {
                listEl.append(el);
            }
            setLoadedFirst(true);
            (_c = (_b = props.scrollable).checkForTriggers) === null || _c === void 0 ? void 0 : _c.call(_b);
        }));
    };
    savedMusicLoader.extraOnLoadedMore = () => {
        if (savedMusicLoader.isFullyLoaded) {
            setLoaded(true);
        }
    };
    savedMusicLoader.setOptions({
        loadCount: 50,
        loadWhenLeft: 5,
        processItem: (message) => {
            appMediaPlaybackController.addMedia({
                message,
                autoload: false,
                clean: false,
                middleware
            });
            return { peerId: message.peerId, mid: message.mid };
        }
    });
    onMount(() => {
        savedMusicLoader.load(true);
        let contextMenuTarget;
        createContextMenu({
            listenTo: listEl,
            buttons: [{
                    icon: 'forward',
                    text: 'Forward',
                    onClick: () => __awaiter(this, void 0, void 0, function* () {
                        const msg = contextMenuTarget === null || contextMenuTarget === void 0 ? void 0 : contextMenuTarget.message;
                        if (!msg)
                            return;
                        yield rootScope.managers.appMessagesManager.saveMessages([msg]);
                        showForwardPopup({ [msg.peerId]: [msg.mid] });
                    })
                }, {
                    icon: 'download',
                    text: 'MediaViewer.Context.Download',
                    onClick: () => {
                        var _a, _b;
                        if (!contextMenuTarget)
                            return;
                        const doc = (_b = (_a = contextMenuTarget.message) === null || _a === void 0 ? void 0 : _a.media) === null || _b === void 0 ? void 0 : _b.document;
                        if (doc)
                            appDownloadManager.downloadToDisc({ media: doc });
                    }
                }],
            findElement: (e) => {
                const el = e.target.closest('.audio');
                if (el)
                    contextMenuTarget = el;
                return el;
            }
        });
    });
    props.scrollable.onScrolledBottom = () => {
        if (loaded())
            return;
        savedMusicLoader.load(true);
    };
    return (<div class={styles.content}>
      <Show when={loaded() && !docCount}>
        <div class={styles.empty}>
          {i18n('Chat.Search.NothingFound')}
        </div>
      </Show>
      <Show when={!loadedFirst()}>
        <PreloaderTsx />
      </Show>
      <div class={styles.list} ref={listEl}/>
    </div>);
}
class SavedMusicListLoader extends ListLoader {
    get inTailRegion() { return this.tailCurrentIdx >= 0; }
    constructor(peerId) {
        super({
            loadMore: (_anchor, older, loadCount) => __awaiter(this, void 0, void 0, function* () {
                var _a, _b;
                if (!older) {
                    return { count: (_a = this.count) !== null && _a !== void 0 ? _a : 0, items: [] };
                }
                const result = yield rootScope.managers.appProfileManager.getSavedMusic(peerId.toUserId(), this.offset, loadCount);
                const docs = result.documents;
                this.offset += docs.length;
                (_b = this.onNewDocs) === null || _b === void 0 ? void 0 : _b.call(this, docs);
                const messages = yield Promise.all(docs.map((doc) => createFakeMessage(doc, peerId, this.getFakeMid(doc.id))));
                return { count: result.count, items: messages };
            })
        });
        this.offset = 0;
        this.fakeMidCounter = 0;
        this.docIdToFakeMid = new Map();
        this.loadingFromEnd = false;
        this.loadingMainForward = false;
        this.loadingTailPrev = false;
        this.gapFillingInProgress = false; // stays true until gap is closed
        // tail: items fetched from the end when wrapping, with a gap in the middle
        this.tailEntries = [];
        this.tailOffset = 0;
        this.tailCurrentIdx = -1; // -1 = not in tail region
        this.peerId = peerId;
        this.setLoaded(false, true);
    }
    setCurrent(item) {
        if (item) {
            this.current = undefined; // clear so getMainItems doesn't duplicate
            if (!this.repositionTo(item.mid, item.peerId)) {
                this.current = item; // fallback if item not yet loaded
            }
        }
        else {
            this.current = item;
        }
    }
    getFakeMid(docId) {
        let mid = this.docIdToFakeMid.get(docId);
        if (mid === undefined) {
            mid = -(++this.fakeMidCounter);
            this.docIdToFakeMid.set(docId, mid);
        }
        return mid;
    }
    ;
    itemMatches(item, mid, peerId) {
        return item.mid === mid && item.peerId === peerId;
    }
    loadTailChunk(offset, count) {
        return __awaiter(this, void 0, void 0, function* () {
            const result = yield rootScope.managers.appProfileManager.getSavedMusic(this.peerId.toUserId(), offset, count);
            const docs = result.documents;
            const entries = [];
            for (const doc of docs) {
                const message = yield createFakeMessage(doc, this.peerId, this.getFakeMid(doc.id));
                const item = this.processItem ? yield this.processItem(message) : { peerId: message.peerId, mid: message.mid };
                if (item) {
                    entries.push({ item: item, doc });
                }
            }
            return entries;
        });
    }
    loadFromEnd(jumpToLast) {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.loadingFromEnd || !this.count)
                return;
            this.loadingFromEnd = true;
            try {
                const tailOffset = Math.max(this.offset, this.count - this.loadCount);
                const tailCount = this.count - tailOffset;
                if (tailOffset <= this.offset) {
                    if (jumpToLast) {
                        yield this.load(true);
                        const allItems = this.getMainItems();
                        if (allItems.length > 0) {
                            this.goToMainIndex(allItems, allItems.length - 1, true, false);
                        }
                    }
                    return;
                }
                this.tailEntries = yield this.loadTailChunk(tailOffset, tailCount);
                this.tailOffset = tailOffset;
                if (jumpToLast && this.tailEntries.length > 0) {
                    this.enterTailRegion(this.tailEntries.length - 1, true);
                }
            }
            finally {
                this.loadingFromEnd = false;
            }
        });
    }
    enterTailRegion(idx, dispatchJump) {
        var _a;
        if (idx < 0 || idx >= this.tailEntries.length)
            return;
        if (!this.inTailRegion && this.current) {
            this.next.unshift(this.current);
        }
        this.tailCurrentIdx = idx;
        this.current = this.tailEntries[idx].item;
        dispatchJump && ((_a = this.onJump) === null || _a === void 0 ? void 0 : _a.call(this, this.current, false));
        this.prefetchTail();
    }
    prefetchTail() {
        if (!this.inTailRegion)
            return;
        const fromStart = this.tailCurrentIdx;
        if (fromStart < this.loadWhenLeft && this.tailOffset > this.offset) {
            if (!this.loadingTailPrev) {
                this.loadTailPrevious();
            }
            if (!this.gapFillingInProgress) {
                this.gapFillingInProgress = true;
                this.loadMainForward();
            }
        }
    }
    loadMainForward() {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.loadingMainForward)
                return;
            this.loadingMainForward = true;
            try {
                yield this.load(true);
                this.tryMergeTail();
            }
            finally {
                this.loadingMainForward = false;
                this.gapFillingInProgress = false;
            }
        });
    }
    prefetchMain() {
        if (this.inTailRegion)
            return;
        const mainItems = this.getMainItems();
        const currentIdx = this.getMainCurrentIndex();
        if (currentIdx < 0)
            return;
        const fromStart = currentIdx;
        const fromEnd = mainItems.length - 1 - currentIdx;
        if ((fromStart < this.loadWhenLeft && this.loadedAllUp) ||
            (fromEnd < this.loadWhenLeft && !this.loadedAllDown)) {
            if (!this.tailEntries.length && this.count && this.offset < this.count) {
                this.loadFromEnd(false);
            }
        }
    }
    loadTailPrevious(pendingNav) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (this.loadingTailPrev)
                return;
            this.loadingTailPrev = true;
            try {
                const chunkStart = Math.max(this.offset, this.tailOffset - this.loadCount);
                const chunkCount = this.tailOffset - chunkStart;
                if (chunkCount <= 0) {
                    this.tryMergeTail();
                    if (pendingNav) {
                        pendingNav.round ? this.goRound(pendingNav.length, pendingNav.dispatchJump) : this.go(pendingNav.length, pendingNav.dispatchJump);
                    }
                    return;
                }
                const newEntries = yield this.loadTailChunk(chunkStart, chunkCount);
                if (this.inTailRegion) {
                    this.tailCurrentIdx += newEntries.length;
                }
                this.tailEntries.unshift(...newEntries);
                this.tailOffset = chunkStart;
                this.tryMergeTail();
                (_a = this.onLoadedMore) === null || _a === void 0 ? void 0 : _a.call(this);
                if (pendingNav) {
                    pendingNav.round ? this.goRound(pendingNav.length, pendingNav.dispatchJump) : this.go(pendingNav.length, pendingNav.dispatchJump);
                }
            }
            finally {
                this.loadingTailPrev = false;
            }
        });
    }
    tryMergeTail() {
        var _a, _b, _c, _d;
        if (!this.tailEntries.length)
            return;
        if (this.offset >= this.tailOffset) {
            const wasInTail = this.inTailRegion;
            const currentTailItem = wasInTail ? (_a = this.tailEntries[this.tailCurrentIdx]) === null || _a === void 0 ? void 0 : _a.item : undefined;
            if (wasInTail) {
                this.current = undefined;
                this.tailCurrentIdx = -1;
            }
            // build combined list: main items + tail items (deduped)
            const mainItems = this.getMainItems();
            const existingMids = new Set(mainItems.map((i) => i.mid));
            if (this.current)
                existingMids.add(this.current.mid);
            const newTailEntries = this.tailEntries.filter((e) => !existingMids.has(e.item.mid));
            const allItems = [...mainItems, ...newTailEntries.map((e) => e.item)];
            this.setLoaded(true, true);
            this.tailEntries = [];
            if (newTailEntries.length) {
                (_b = this.onNewDocs) === null || _b === void 0 ? void 0 : _b.call(this, newTailEntries.map((e) => e.doc));
            }
            // find the target current position
            const targetMid = (_c = currentTailItem === null || currentTailItem === void 0 ? void 0 : currentTailItem.mid) !== null && _c !== void 0 ? _c : (_d = this.current) === null || _d === void 0 ? void 0 : _d.mid;
            const targetIdx = targetMid !== undefined ? allItems.findIndex((i) => i.mid === targetMid) : -1;
            if (targetIdx === -1 && this.current) {
                // current not in allItems, keep as-is but update prev/next
                this.previous.length = 0;
                this.next.length = 0;
                this.next.push(...allItems);
            }
            else if (targetIdx !== -1) {
                this.previous.length = 0;
                this.previous.push(...allItems.slice(0, targetIdx));
                this.current = allItems[targetIdx];
                this.next.length = 0;
                this.next.push(...allItems.slice(targetIdx + 1));
            }
            else {
                // no current, just put everything in next
                this.previous.length = 0;
                this.next.length = 0;
                this.next.push(...allItems);
            }
        }
    }
    setOptions(options) {
        var _a, _b;
        this.processItem = options.processItem;
        this.loadCount = (_a = options.loadCount) !== null && _a !== void 0 ? _a : 50;
        this.loadWhenLeft = (_b = options.loadWhenLeft) !== null && _b !== void 0 ? _b : 20;
        this.onJump = options.onJump;
        this.onEmptied = options.onEmptied;
        const callerOnLoadedMore = options.onLoadedMore;
        this.onLoadedMore = () => {
            var _a;
            // dedup: remove any items from prev/next that duplicate current or each other
            const seenMids = new Set();
            if (this.current)
                seenMids.add(this.current.mid);
            // filter previous
            for (let i = this.previous.length - 1; i >= 0; i--) {
                const mid = this.previous[i].mid;
                if (seenMids.has(mid)) {
                    this.previous.splice(i, 1);
                }
                else {
                    seenMids.add(mid);
                }
            }
            // filter next
            for (let i = 0; i < this.next.length; i++) {
                const mid = this.next[i].mid;
                if (seenMids.has(mid)) {
                    this.next.splice(i, 1);
                    i--;
                }
                else {
                    seenMids.add(mid);
                }
            }
            this.tryMergeTail();
            callerOnLoadedMore === null || callerOnLoadedMore === void 0 ? void 0 : callerOnLoadedMore();
            (_a = this.extraOnLoadedMore) === null || _a === void 0 ? void 0 : _a.call(this);
            this.prefetchMain();
        };
    }
    get isFullyLoaded() {
        return this.loadedAllDown;
    }
    reset(loadedAll = false) {
        if (this.current || this.previous.length || this.next.length) {
            return;
        }
        super.reset(loadedAll);
        this.offset = 0;
        this.tailCurrentIdx = -1;
        this.tailEntries = [];
        this.tailOffset = 0;
        this.gapFillingInProgress = false;
    }
    cleanup() { }
    getMainItems() {
        const items = [...this.previous];
        if (this.current && !this.inTailRegion)
            items.push(this.current);
        items.push(...this.next);
        return items;
    }
    getMainCurrentIndex() {
        if (this.inTailRegion || !this.current)
            return -1;
        return this.previous.length;
    }
    goToMainIndex(items, idx, dispatchJump, older) {
        var _a;
        if (idx < 0 || idx >= items.length)
            return undefined;
        this.tailCurrentIdx = -1;
        this.previous.length = 0;
        this.previous.push(...items.slice(0, idx));
        this.current = items[idx];
        this.next.length = 0;
        this.next.push(...items.slice(idx + 1));
        dispatchJump && ((_a = this.onJump) === null || _a === void 0 ? void 0 : _a.call(this, this.current, older));
        return this.current;
    }
    syncTailRegion() {
        if (this.inTailRegion || !this.current || !this.tailEntries.length)
            return;
        const idx = this.tailEntries.findIndex((e) => this.itemMatches(e.item, this.current.mid, this.current.peerId));
        if (idx !== -1) {
            this.tailCurrentIdx = idx;
        }
    }
    goRound(length, dispatchJump) {
        this.syncTailRegion();
        this.tryMergeTail();
        const dispatch = dispatchJump !== null && dispatchJump !== void 0 ? dispatchJump : true;
        if (this.inTailRegion) {
            return this.goRoundInTail(length, dispatch);
        }
        const mainItems = this.getMainItems();
        const currentIdx = this.getMainCurrentIndex();
        let targetIdx = currentIdx + length;
        if (targetIdx >= mainItems.length && !this.loadedAllDown && !this.tailEntries.length) {
            this.load(true);
            return undefined;
        }
        if (targetIdx < 0 && !this.loadedAllUp) {
            this.load(false);
            return undefined;
        }
        if (mainItems.length > 0) {
            if (targetIdx < 0 && this.loadedAllUp) {
                if (this.loadedAllDown) {
                    targetIdx = mainItems.length - 1;
                }
                else if (this.tailEntries.length > 0) {
                    this.enterTailRegion(this.tailEntries.length - 1, dispatch);
                    return this.current;
                }
                else {
                    this.loadFromEnd(true);
                    return undefined;
                }
            }
            else if (targetIdx >= mainItems.length) {
                if (this.tailEntries.length > 0) {
                    this.enterTailRegion(0, dispatch);
                    return this.current;
                }
                else if (this.loadedAllDown) {
                    targetIdx = 0;
                }
            }
        }
        if (targetIdx < 0 || targetIdx >= mainItems.length)
            return undefined;
        const result = this.goToMainIndex(mainItems, targetIdx, dispatch, length > 0);
        if (this.next.length < this.loadWhenLeft && !this.loadedAllDown) {
            this.load(true);
        }
        this.prefetchMain();
        return result;
    }
    goRoundInTail(length, dispatchJump) {
        var _a;
        const targetIdx = this.tailCurrentIdx + length;
        if (targetIdx < 0) {
            if (this.offset >= this.tailOffset) {
                this.tryMergeTail();
                return this.goRound(length, dispatchJump);
            }
            this.loadTailPrevious({ length, dispatchJump, round: true });
            return undefined;
        }
        if (targetIdx >= this.tailEntries.length) {
            this.current = undefined;
            this.tailCurrentIdx = -1;
            const mainItems = this.getMainItems();
            if (mainItems.length > 0) {
                return this.goToMainIndex(mainItems, 0, dispatchJump, true);
            }
            return undefined;
        }
        this.tailCurrentIdx = targetIdx;
        this.current = this.tailEntries[targetIdx].item;
        dispatchJump && ((_a = this.onJump) === null || _a === void 0 ? void 0 : _a.call(this, this.current, length > 0));
        this.prefetchTail();
        return this.current;
    }
    go(length, dispatchJump = true) {
        this.syncTailRegion();
        this.tryMergeTail();
        if (this.inTailRegion) {
            return this.goInTail(length, dispatchJump);
        }
        const mainItems = this.getMainItems();
        const currentIdx = this.getMainCurrentIndex();
        const targetIdx = currentIdx + length;
        if (targetIdx < 0 || targetIdx >= mainItems.length) {
            if (targetIdx >= mainItems.length && !this.loadedAllDown && !this.tailEntries.length) {
                this.load(true);
            }
            return undefined;
        }
        const result = this.goToMainIndex(mainItems, targetIdx, dispatchJump, length > 0);
        if (this.next.length < this.loadWhenLeft && !this.loadedAllDown) {
            this.load(true);
        }
        this.prefetchMain();
        return result;
    }
    goInTail(length, dispatchJump) {
        var _a;
        const targetIdx = this.tailCurrentIdx + length;
        if (targetIdx < 0) {
            if (this.offset >= this.tailOffset) {
                this.tryMergeTail();
                return this.go(length, dispatchJump);
            }
            this.loadTailPrevious({ length, dispatchJump, round: false });
            return undefined;
        }
        if (targetIdx >= this.tailEntries.length) {
            return undefined;
        }
        this.tailCurrentIdx = targetIdx;
        this.current = this.tailEntries[targetIdx].item;
        dispatchJump && ((_a = this.onJump) === null || _a === void 0 ? void 0 : _a.call(this, this.current, length > 0));
        this.prefetchTail();
        return this.current;
    }
    getPrevious(withOtherSide) {
        const prev = this.inTailRegion ? this.tailEntries.slice(0, this.tailCurrentIdx).map((e) => e.item) : this.previous;
        if (withOtherSide)
            return [...prev, ...this.getNext()];
        return prev;
    }
    getNext(withOtherSide) {
        const next = this.inTailRegion ? this.tailEntries.slice(this.tailCurrentIdx + 1).map((e) => e.item) : this.next;
        if (withOtherSide)
            return [...next, ...this.getPrevious()];
        return next;
    }
    // move current position to a known item without resetting the loader state
    // used when user clicks on a track that's already loaded in main or tail
    repositionTo(mid, peerId) {
        if (this.tailEntries.length) {
            const tailIdx = this.tailEntries.findIndex((e) => this.itemMatches(e.item, mid, peerId));
            if (tailIdx !== -1) {
                this.enterTailRegion(tailIdx, false);
                return true;
            }
        }
        const mainItems = this.getMainItems();
        const mainIdx = mainItems.findIndex((item) => this.itemMatches(item, mid, peerId));
        if (mainIdx !== -1) {
            this.goToMainIndex(mainItems, mainIdx, false, false);
            this.prefetchMain();
            return true;
        }
        return false;
    }
    getCurrent() {
        return this.current;
    }
}
export default class AppSavedMusicTab extends SliderSuperTab {
    init() {
        this.container.classList.add(styles.container);
        this.setTitle('SavedMusicTab');
        this.dispose = render(() => (<SavedMusicContent peerId={this.peerId} scrollable={this.scrollable}/>), this.scrollable.container);
    }
    onCloseAfterTimeout() {
        super.onCloseAfterTimeout();
        this.dispose();
    }
}
