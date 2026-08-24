var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { isMessageSensitive } from '@appManagers/utils/messages/isMessageRestricted';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import forEachReverse from '@helpers/array/forEachReverse';
import filterChatPhotosMessages from '@helpers/filterChatPhotosMessages';
import ListLoader from '@helpers/listLoader';
export default class SearchListLoader extends ListLoader {
    constructor(options = {}) {
        var _a;
        super(Object.assign(Object.assign({}, options), { loadMore: (anchor, older, loadCount) => __awaiter(this, void 0, void 0, function* () {
                var _a;
                const backLimit = older ? 0 : loadCount;
                let offsetId = (_a = anchor === null || anchor === void 0 ? void 0 : anchor.mid) !== null && _a !== void 0 ? _a : this.searchContext.maxId;
                if (!older)
                    offsetId = yield this.managers.appMessagesIdsManager.incrementMessageId(offsetId, 1);
                const peerId = this.searchContext.peerId || (anchor === null || anchor === void 0 ? void 0 : anchor.peerId);
                return this.managers.appMessagesManager.getHistory(Object.assign(Object.assign({}, this.searchContext), { peerId,
                    offsetId, offsetPeerId: !peerId ? anchor === null || anchor === void 0 ? void 0 : anchor.peerId : undefined, limit: backLimit ? 0 : loadCount, backLimit })).then((value) => {
                    /* if(DEBUG) {
                      this.log('loaded more media by maxId:', maxId, value, older, this.reverse);
                    } */
                    // * a cached (non-global) search returns only mids, resolve them before filtering
                    if (!value.messages) {
                        value.messages = value.history.map((mid) => apiManagerProxy.getMessageByPeer(peerId, mid));
                    }
                    if (this.searchContext.inputFilter._ === 'inputMessagesFilterChatPhotos') {
                        filterChatPhotosMessages(value);
                    }
                    if (value.nextRate) {
                        this.searchContext.nextRate = value.nextRate;
                    }
                    return { count: value.count, items: value.messages };
                });
            }), processItem: (message) => __awaiter(this, void 0, void 0, function* () {
                const filtered = yield this.filterMids([message.mid]);
                if (!filtered.length) {
                    return;
                }
                return options.processItem(message);
            }) }));
        this.onHistoryDelete = ({ peerId, msgs }) => {
            const shouldBeDeleted = (item) => item.peerId === peerId && msgs.has(item.mid);
            const filter = (item, idx, arr) => {
                if (shouldBeDeleted(item)) {
                    arr.splice(idx, 1);
                }
            };
            forEachReverse(this.previous, filter);
            forEachReverse(this.next, filter);
            if (this.current && shouldBeDeleted(this.current)) {
                this.current = undefined;
                /* if(this.go(1)) {
                  this.previous.splice(this.previous.length - 1, 1);
                } else if(this.go(-1)) {
                  this.next.splice(0, 1);
                } else  */ if (this.onEmptied) {
                    this.onEmptied();
                }
            }
        };
        this.onHistoryMultiappend = (message) => __awaiter(this, void 0, void 0, function* () {
            const { searchContext } = this;
            if (searchContext.folderId !== undefined) {
                return;
            }
            // because it's reversed
            if (!this.loadedAllUp || this.loadPromiseUp) {
                return;
            }
            if (message.peerId !== searchContext.peerId) {
                return;
            }
            const filtered = yield this.filterMids([message.mid]);
            if (this.searchContext !== searchContext)
                return;
            const targets = (yield Promise.all(filtered.map((message) => this.processItem(message)))).filter(Boolean);
            if (this.searchContext !== searchContext)
                return;
            if (!targets.length) {
                return;
            }
            // * it can be already added because of `message_sent`
            const allTargets = this.previous.concat(this.next, this.current ? [this.current] : []);
            if (allTargets.some((item) => (item === null || item === void 0 ? void 0 : item.mid) === message.mid)) {
                return;
            }
            if (!this.current) {
                this.previous.push(...targets);
            }
            else {
                this.next.push(...targets);
            }
        });
        this.onMessageSent = ({ message }) => {
            this.onHistoryMultiappend(message);
        };
        (_a = this.managers) !== null && _a !== void 0 ? _a : (this.managers = rootScope.managers);
        rootScope.addEventListener('history_delete', this.onHistoryDelete);
        rootScope.addEventListener('history_multiappend', this.onHistoryMultiappend);
        rootScope.addEventListener('message_sent', this.onMessageSent);
        if (!options.isInner) {
            this.otherSideLoader = new SearchListLoader(Object.assign(Object.assign({}, options), { isInner: true }));
            // this.otherSideLoader.onLoadedMore = () => {
            // };
        }
    }
    filterMids(mids) {
        return __awaiter(this, void 0, void 0, function* () {
            const storageKey = `${this.searchContext.peerId}_${this.searchContext.isScheduled ? 'scheduled' : 'history'}`;
            let filtered = (yield this.managers.appMessagesManager.filterMessagesByInputFilterFromStorage(this.searchContext.inputFilter._, mids, storageKey, mids.length));
            if (this.searchContext.skipSensitive) {
                filtered = filtered.filter((message) => !isMessageSensitive(message));
            }
            return filtered;
        });
    }
    setSearchContext(context) {
        this.searchContext = context;
        if (this.searchContext.folderId !== undefined) {
            this.loadedAllUp = true;
            if (this.searchContext.nextRate === undefined) {
                this.loadedAllDown = true;
            }
        }
        if (this.searchContext.inputFilter._ === 'inputMessagesFilterChatPhotos') {
            this.loadedAllUp = true;
        }
        if (this.searchContext.useSearch === false) {
            this.loadedAllDown = this.loadedAllUp = true;
        }
        if (this.otherSideLoader) {
            this.otherSideLoader.setSearchContext(context);
        }
    }
    reset() {
        super.reset();
        this.searchContext = undefined;
        if (this.otherSideLoader) {
            this.otherSideLoader.reset();
        }
    }
    getPrevious(withOtherSide) {
        let previous = this.previous;
        if (this.otherSideLoader && withOtherSide) {
            previous = previous.concat(this.otherSideLoader.previous);
        }
        return previous;
    }
    getNext(withOtherSide) {
        let next = this.next;
        if (this.otherSideLoader && withOtherSide) {
            next = next.concat(this.otherSideLoader.next);
        }
        return next;
    }
    getCurrent() {
        var _a;
        return this.current || ((_a = this.otherSideLoader) === null || _a === void 0 ? void 0 : _a.current);
    }
    goToOtherEnd(length) {
        if (length > 0)
            return this.go(-this.previous.length);
        else
            return this.go(this.next.length);
    }
    goRound(length, dispatchJump) {
        var _a;
        let ret;
        if ((_a = this.otherSideLoader) === null || _a === void 0 ? void 0 : _a.current) {
            ret = this.otherSideLoader.goUnsafe(length, dispatchJump);
            if (ret.item) {
                return ret.item;
            }
            length = ret.leftLength;
            if (!(length > 0 ? this.otherSideLoader.next : this.otherSideLoader.previous).length) {
                const loaded = length > 0 ? this.otherSideLoader.loadedAllUp : this.otherSideLoader.loadedAllDown;
                if (!loaded) { // do not reset anything until it's loaded
                    return;
                }
                // if other side is loaded too will start from its begin
                if ((length > 0 && (this.otherSideLoader.searchContext.maxId === 1 || this.otherSideLoader.loadedAllDown)) ||
                    (length < 0 && (this.otherSideLoader.searchContext.maxId === 0 || this.otherSideLoader.loadedAllUp))) {
                    return this.otherSideLoader.goToOtherEnd(length);
                }
                this.otherSideLoader.unsetCurrent(length > 0);
            }
        }
        ret = this.goUnsafe(length, dispatchJump);
        if (!ret.item) {
            if (this.loadedAllUp && this.loadedAllDown) { // just use the same loader if the list is too short
                return this.goToOtherEnd(length);
            }
            else if (this.otherSideLoader) {
                length = ret.leftLength;
                ret = this.otherSideLoader.goUnsafe(length, dispatchJump);
                if (ret.item) {
                    this.unsetCurrent(length > 0);
                }
            }
        }
        return ret === null || ret === void 0 ? void 0 : ret.item;
    }
    // public setTargets(previous: Item[], next: Item[], reverse: boolean) {
    //   super.setTargets(previous, next, reverse);
    // }
    setCurrent(item) {
        this.current = item;
    }
    setLoaded(down, value) {
        var _a;
        const changed = super.setLoaded(down, value);
        if (changed &&
            this.otherSideLoader &&
            value &&
            ((_a = this.searchContext) === null || _a === void 0 ? void 0 : _a.useSearch) !== false /*  &&
        (this.reverse ? this.loadedAllUp : this.loadedAllDown) */) {
            const reverse = this.loadedAllUp;
            this.otherSideLoader.setSearchContext(Object.assign(Object.assign({}, this.searchContext), { maxId: reverse ? 1 : 0 }));
            // these 'reverse' are different, not a mistake here.
            this.otherSideLoader.reverse = this.reverse;
            this.otherSideLoader.setLoaded(reverse, true);
            this.otherSideLoader.load(!reverse);
        }
        return changed;
    }
    cleanup() {
        this.reset();
        rootScope.removeEventListener('history_delete', this.onHistoryDelete);
        rootScope.removeEventListener('history_multiappend', this.onHistoryMultiappend);
        rootScope.removeEventListener('message_sent', this.onMessageSent);
        this.onEmptied = undefined;
        if (this.otherSideLoader) {
            this.otherSideLoader.cleanup();
            this.otherSideLoader = undefined;
        }
    }
}
