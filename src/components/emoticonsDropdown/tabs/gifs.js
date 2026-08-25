var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import GifsMasonry from '@components/gifsMasonry';
import { putPreloader } from '@components/putPreloader';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import EmoticonsTabC from '@components/emoticonsDropdown/tab';
import safeAssign from '@helpers/object/safeAssign';
import { i18n } from '@lib/langPack';
import { getMiddleware } from '@helpers/middleware';
import rootScope from '@lib/rootScope';
export default class GifsTab extends EmoticonsTabC {
    constructor(options) {
        super({
            managers: options.managers,
            noMenu: true,
            searchFetcher: (value) => {
                var _a;
                if (!value) {
                    // * the cache lives for one search, exactly like tdesktop's cancelGifsSearch
                    (_a = this.searchCache) === null || _a === void 0 ? void 0 : _a.clear();
                    return { documents: [], nextOffset: '', query: value };
                }
                return this.getSearchResults(value);
            },
            groupFetcher: (group) => {
                if ((group === null || group === void 0 ? void 0 : group._) !== 'emojiGroup')
                    return { documents: [], nextOffset: '', query: '' };
                return this.getSearchResults(group.emoticons.join(''));
            },
            // * only a value that still has to be asked for waits out the debounce - clearing the
            // * search and returning to an already fetched query both answer at once
            searchVerifyDebounce: (value) => {
                var _a;
                value = value.trim();
                return !!value && !((_a = this.searchCache) === null || _a === void 0 ? void 0 : _a.has(value));
            },
            processSearchResult: (_a) => __awaiter(this, [_a], void 0, function* ({ data, searching, grouping }) {
                if (!searching && !grouping) {
                    return;
                }
                // * `data` is undefined until the first fetch resolves and again whenever one fails
                const gifs = data === null || data === void 0 ? void 0 : data.documents;
                if (!(gifs === null || gifs === void 0 ? void 0 : gifs.length)) {
                    const span = i18n('NoGIFsFound');
                    span.classList.add('emoticons-not-found');
                    return span;
                }
                const middlewareHelper = getMiddleware();
                const middleware = middlewareHelper.get();
                const container = this.categoriesContainer.cloneNode(false);
                const { masonry, container: gifsContainer } = this.createMasonry(middleware);
                gifs.forEach((doc) => masonry.add(doc));
                container.append(gifsContainer);
                const old = this.scrollable.onAdditionalScroll;
                this.scrollable.onAdditionalScroll = () => {
                    old === null || old === void 0 ? void 0 : old();
                    const { nextOffset } = data;
                    if (!nextOffset) {
                        return;
                    }
                    // prevent multiple requests
                    data.nextOffset = undefined;
                    this.managers.appGifsManager.searchGifs(data.query, nextOffset).then((result) => {
                        // * this view is what the results were rendered into - once it is gone the page
                        // * has nowhere to go, so put the offset back and let the next view ask again,
                        // * otherwise the rebuilt view would carry on past a page it never got
                        if (!middleware()) {
                            data.nextOffset = nextOffset;
                            return;
                        }
                        result.documents.forEach((doc) => masonry.add(doc));
                        data.documents.push(...result.documents);
                        data.nextOffset = result.nextOffset;
                    }, () => {
                        // * let a later scroll retry the page instead of ending the list here
                        data.nextOffset = nextOffset;
                    });
                };
                return {
                    cleanup: () => {
                        this.scrollable.onAdditionalScroll = old;
                        middlewareHelper.destroy();
                    },
                    element: container
                };
            }),
            searchNoLoader: true,
            searchPlaceholder: 'SearchGIFs',
            searchType: 'gifs',
            // * every keystroke is an inline bot query - firing one per character earns a
            // * multi-minute FLOOD_WAIT that freezes the whole panel on its last results.
            // * 400ms is what tdesktop waits (kSearchRequestDelay in gifs_list_widget.cpp)
            searchDebounceTime: 400
        });
        safeAssign(this, options);
        this.container.classList.add('gifs-padding');
        this.content.id = 'content-gifs';
    }
    getSearchResults(query) {
        var _a;
        const cache = (_a = this.searchCache) !== null && _a !== void 0 ? _a : (this.searchCache = new Map());
        const cached = cache.get(query);
        if (cached) {
            return cached;
        }
        // * the promise is cached too so the pending query is never requested twice, and it is
        // * swapped for the plain results afterwards - a repeat of the query then resolves
        // * synchronously and the search input skips its debounce for it
        const promise = this.managers.appGifsManager.searchGifs(query).then((result) => {
            const results = Object.assign(Object.assign({}, result), { query });
            // * the search may have been cancelled (dropping the cache) while this was in flight -
            // * results of a search that is over must not reappear in the next one
            if (cache.get(query) === promise) {
                cache.set(query, results);
            }
            return results;
        }, (err) => {
            cache.delete(query);
            throw err;
        });
        cache.set(query, promise);
        return promise;
    }
    createMasonry(middleware) {
        const gifsContainer = document.createElement('div');
        gifsContainer.classList.add('gifs-masonry');
        const detachClickEvent = attachClickEvent(gifsContainer, this.emoticonsDropdown.onMediaClick);
        const masonry = new GifsMasonry(gifsContainer, this.animationGroup, this.scrollable);
        middleware.onDestroy(() => {
            masonry.clear();
            detachClickEvent();
        });
        this.emoticonsDropdown.addLazyLoadQueueRepeat(masonry.lazyLoadQueue, masonry.processInvisibleDiv, middleware);
        return { masonry, container: gifsContainer };
    }
    init() {
        super.init();
        const middleware = this.middlewareHelper.get();
        const { masonry, container } = this.createMasonry(middleware);
        this.categoriesContainer.append(container);
        const preloader = putPreloader(this.content, true);
        let rendered = 0;
        const onGifsUpdated = (gifs) => {
            masonry.update(gifs);
            rendered = gifs.length;
        };
        this.managers.appGifsManager.getGifs().then((docs) => {
            masonry.addBatch(docs);
            rendered = docs.length;
            preloader.remove();
        });
        const onGifsUpdatedPostponed = this.postponedEvent(onGifsUpdated);
        rootScope.addEventListener('gifs_updated', (gifs) => {
            // a shorter list means a gif was taken out of the saved ones — the user did that and has
            // to see it go; a list of the same length is the reorder that follows using one, which
            // waits for the panel to hide
            (gifs.length < rendered ? onGifsUpdated : onGifsUpdatedPostponed)(gifs);
        });
        this.attachHelpers({
            isGif: true
        });
        this.init = undefined;
    }
}
