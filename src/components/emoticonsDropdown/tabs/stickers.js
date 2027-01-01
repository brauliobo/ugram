import lottieLoader from '@lib/lottie/lottieLoader';
import { EmoticonsDropdown } from '..';
import findUpClassName from '@helpers/dom/findUpClassName';
import mediaSizes from '@helpers/mediaSizes';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import { putPreloader } from '@components/putPreloader';
import showStickersPopup from '@components/popups/stickers';
import findAndSplice from '@helpers/array/findAndSplice';
import { attachClickEvent, simulateClickEvent } from '@helpers/dom/clickEvent';
import noop from '@helpers/noop';
import ButtonIcon from '@components/buttonIcon';
import confirmationPopup from '@components/confirmationPopup';
import VisibilityIntersector from '@components/visibilityIntersector';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import forEachReverse from '@helpers/array/forEachReverse';
import { EmoticonsTabStyles } from '@components/emoticonsDropdown/category';
import EmoticonsTabC from '@components/emoticonsDropdown/tab';
import { i18n } from '@lib/langPack';
import GroupSetController, { GROUP_SET_CATEGORY_ID } from '@components/emoticonsDropdown/groupSet';
import { createGroupSetHeaderButton, getGroupSetTitle, isGroupSetHidden, openGroupSetTab, setGroupSetHidden } from '@components/emoticonsDropdown/groupSetSection';
import Icon from '@components/icon';
import backend, {BACKEND_EVENTS} from '@backend';
import {EmojiGroupKind, StickerSetRefKind} from '@backend/model';
import host, {HOST_EVENTS} from '@/host';
class StickersTab extends EmoticonsTabC {
    constructor() {
        super({
            searchFetcher: async(value) => {
                if (!value)
                    return [];
                return backend.stickers.searchStickers(value);
            },
            groupFetcher: async(group) => {
                if (!group)
                    return [];
                if (backend.model.peer.emojiGroupKind(group) === EmojiGroupKind.PREMIUM) {
                    return backend.stickers.getPremiumStickers();
                }
                return backend.stickers.getStickersByEmoticon({ emoticon: group.emoticons, includeServerStickers: true });
            },
            processSearchResult: async({ data: stickers, searching, grouping }) => {
                if (!stickers || (!searching && !grouping)) {
                    return;
                }
                if (!stickers.length) {
                    const span = i18n('NoStickersFound');
                    span.classList.add('emoticons-not-found');
                    return span;
                }
                const container = this.categoriesContainer.cloneNode(false);
                const category = this.createCategory({ styles: EmoticonsTabStyles.Stickers });
                const promise = StickersTab.categoryAppendStickers(this, this.stickerRenderer, stickers.length, category, stickers);
                container.append(category.elements.container);
                await promise;
                StickersTab._onCategoryVisibility(category, true);
                return {
                    cleanup: () => {
                        category.middlewareHelper.destroy();
                        this.clearCategoryItems(category, true);
                    },
                    element: container
                };
            },
            // searchNoLoader: true,
            searchPlaceholder: 'SearchStickers',
            searchType: 'stickers'
        });
        this.onCategoryVisibility = ({ target, visible }) => {
            const category = this.categoriesMap.get(target);
            // the set's documents resolve asynchronously, so this can fire for a category that was
            // already deleted — leaving a chat drops the group's set that way
            if (!category) {
                return;
            }
            StickersTab._onCategoryVisibility(category, visible);
        };
        this.setTyping = (cancel = false) => {
            if (!cancel && (!this.emoticonsDropdown.isActive() || this.emoticonsDropdown.tab !== this)) {
                return;
            }
            host.events.emit(HOST_EVENTS.CHOOSING_STICKER, !cancel);
        };
        this.container.classList.add('stickers-padding');
        this.content.id = 'content-stickers';
    }
    setFavedLimit(limit) {
        const category = this.categories['faved'];
        category.limit = limit;
    }
    initGroupSet() {
        this.groupSetController = new GroupSetController({
            listenerSetter: this.listenerSetter,
            getPeerId: () => { var _a, _b; return this.emoticonsDropdown ? (_b = (_a = this.emoticonsDropdown.chatInput) === null || _a === void 0 ? void 0 : _a.chat) === null || _b === void 0 ? void 0 : _b.peerId : undefined; },
            isHidden: (chatId, set) => isGroupSetHidden(chatId, set),
            isInstalled: (set) => !!this.categories[set.id],
            render: (state) => this.renderGroupSet(state),
            remove: () => this.deleteCategory(this.categories[GROUP_SET_CATEGORY_ID])
        });
        if (this.emoticonsDropdown) {
            this.listenerSetter.add(this.emoticonsDropdown)('opened', () => this.groupSetController.update());
            // the tab is built on the first open, after that open's event already fired
            this.groupSetController.update();
        }
    }
    /**
     * Reuses the menu tab's own click: it already handles making the category active and
     * scrolling the panel to it, including the bookkeeping that keeps the scroll spy quiet.
     */
    scrollToGroupSet() {
        var _a;
        const menuTab = (_a = this.categories[GROUP_SET_CATEGORY_ID]) === null || _a === void 0 ? void 0 : _a.elements.menuTab;
        if (menuTab) {
            simulateClickEvent(menuTab);
        }
    }
    /**
     * A collapsed section belongs below every other set, but sets keep arriving — the initial
     * load and later installs both append — so its place has to be reclaimed afterwards.
     */
    repositionGroupSet() {
        const category = this.categories[GROUP_SET_CATEGORY_ID];
        if (category && this.groupSetHidden) {
            this.positionCategory(category, false);
        }
    }
    renderGroupSet(state) {
        const { set, canEdit, hidden } = state;
        this.groupSetHidden = hidden;
        const chatId = this.groupSetController.getCurrentChatId();
        const category = this.createCategory({
            id: GROUP_SET_CATEGORY_ID,
            stickerSet: set,
            title: getGroupSetTitle(set),
            styles: EmoticonsTabStyles.Stickers
        });
        category.elements.title.append(createGroupSetHeaderButton({
            canEdit,
            hidden,
            onClick: () => {
                if (canEdit) {
                    openGroupSetTab(chatId, false);
                    return;
                }
                setGroupSetHidden(chatId, set, false, !hidden);
                this.groupSetController.update().then(() => {
                    // bringing it back should show it, not just move it up the list
                    if (hidden)
                        this.scrollToGroupSet();
                });
            }
        }));
        // hidden sections sink below the user's own sets, exactly like tdesktop's Hidden place
        this.positionCategory(category, !hidden);
        if (set) {
            StickersTab.categoryAppendStickers(this, this.stickerRenderer, set.count, category, backend.stickers.getStickerSet(backend.model.input.stickerSetRef({kind: StickerSetRefKind.ID, stickerSet: set}))
                .then((stickerSet) => stickerSet.documents));
            this.renderStickerSetThumb({
                set,
                menuTabPadding: category.elements.menuTabPadding,
                middleware: category.middlewareHelper.get()
            });
        }
        else {
            // nothing configured yet: an empty section whose only job is to lead an admin to setup
            category.elements.container.classList.remove('hide');
            category.elements.menuTab.append(Icon('stickers_face'));
        }
    }
    onPeerChanged() {
        var _a;
        if (!this.groupSetController) {
            return;
        }
        this.groupSetController.clear();
        // an open dropdown has to swap the set right away; a closed one resolves on its next open
        if ((_a = this.emoticonsDropdown) === null || _a === void 0 ? void 0 : _a.isActive()) {
            this.groupSetController.update();
        }
    }
    init() {
        super.init();
        this.scrollable.onAdditionalScroll = () => {
            this.setTyping();
        };
        /* stickersDiv.addEventListener('mouseover', (e) => {
          let target = e.target as HTMLElement;
    
          if(target.tagName === 'CANVAS') { // turn on sticker
            let animation = lottieLoader.getAnimation(target.parentElement, EMOTICONSSTICKERGROUP);
    
            if(animation) {
              // @ts-ignore
              if(animation.currentFrame === animation.totalFrames - 1) {
                animation.goToAndPlay(0, true);
              } else {
                animation.play();
              }
            }
          }
        }); */
        const intersectionOptions = this.emoticonsDropdown.intersectionOptions;
        this.categoriesIntersector = new VisibilityIntersector(this.onCategoryVisibility, intersectionOptions);
        this.scrollable.container.addEventListener('click', (e) => {
            const target = e.target;
            if (findUpClassName(target, 'category-title')) {
                const container = findUpClassName(target, 'emoji-category');
                const category = this.categoriesMap.get(container);
                if (category.local) {
                    return;
                }
                showStickersPopup(backend.model.input.stickerSetRef({kind: StickerSetRefKind.ID, stickerSet: category.set}), false, this.emoticonsDropdown.chatInput);
                return;
            }
            this.emoticonsDropdown.onMediaClick(e);
        });
        this.menuOnClickResult = EmoticonsDropdown.menuOnClick(this, this.menu, this.scrollable, this.menuScroll);
        const preloader = putPreloader(this.content, true);
        const onCategoryStickers = (category, stickers) => {
            // if(category.id === 'faved' && category.limit && category.limit < stickers.length) {
            //   category.limit = stickers.length;
            // }
            if (category.limit) {
                stickers = stickers.slice(0, category.limit);
            }
            const ids = new Set(stickers.map((doc) => doc.id));
            forEachReverse(category.items, (item) => {
                if (!ids.has(item.document.id)) {
                    this.deleteSticker(category, item.document, true);
                }
            });
            this.toggleLocalCategory(category, !!stickers.length);
            forEachReverse(stickers, (doc, idx) => {
                this.unshiftSticker(category, doc, true, idx);
            });
            this.spliceExceed(category);
            category.elements.container.classList.remove('hide');
        };
        const favedCategory = this.createLocalCategory({
            id: 'faved',
            title: 'FavoriteStickers',
            icon: 'savedmessages',
            styles: EmoticonsTabStyles.Stickers
        });
        // favedCategory.elements.menuTab.classList.add('active');
        const recentCategory = this.createLocalCategory({
            id: 'recent',
            title: 'Stickers.Recent',
            icon: 'recent',
            styles: EmoticonsTabStyles.Stickers
        });
        recentCategory.limit = 20;
        const clearButton = ButtonIcon('close', { noRipple: true });
        recentCategory.elements.title.append(clearButton);
        attachClickEvent(clearButton, () => {
            confirmationPopup({
                titleLangKey: 'ClearRecentStickersAlertTitle',
                descriptionLangKey: 'ClearRecentStickersAlertMessage',
                button: {
                    langKey: 'Clear'
                }
            }).then(() => {
                backend.stickers.clearRecentStickers();
            }, noop);
        });
        const promises = [
            Promise.all([
                backend.session.getLimits(),
                backend.stickers.getFavedStickersStickers()
            ]).then(([{favoriteStickers}, stickers]) => {
                this.setFavedLimit(favoriteStickers);
                onCategoryStickers(favedCategory, stickers);
            }),
            backend.stickers.getRecentStickersStickers().then((stickers) => {
                onCategoryStickers(recentCategory, stickers);
            }),
            backend.stickers.getAllStickers().then((res) => {
                for (const set of res.sets) {
                    StickersTab.renderStickerSet(this, this.stickerRenderer, set, false);
                }
            })
        ];
        Promise.race(promises).finally(() => {
            preloader.remove();
        });
        Promise.all(promises).finally(() => {
            this.mounted = true;
            this.setTyping();
            const favedCategory = this.categories['faved'];
            const recentCategory = this.categories['recent'];
            this.menuOnClickResult.setActive(favedCategory.items.length ? favedCategory : recentCategory);
            this.repositionGroupSet();
            backend.events.on(BACKEND_EVENTS.STICKERS_INSTALLED, (set) => {
                var _a;
                if(backend.model.media.isStickerSetEmojis(set) || backend.model.media.stickerSetDetails(set).masks) return;
                if (!this.categories[set.id]) {
                    StickersTab.renderStickerSet(this, this.stickerRenderer, set, true);
                    this.repositionGroupSet();
                    // installing the group's own set gives it a category of its own — the group one
                    // beside it would be a duplicate
                    (_a = this.groupSetController) === null || _a === void 0 ? void 0 : _a.update();
                }
            });
        });
        this.stickerRenderer = this.createStickerRenderer();
        this.initGroupSet();
        const onStickerUpdated = ({ type, document, faved }) => {
            const category = this.categories[type === 'faved' ? 'faved' : 'recent'];
            if (category) {
                if (faved) {
                    this.unshiftSticker(category, document);
                }
                else {
                    this.deleteSticker(category, document);
                }
            }
        };
        const onStickerUpdatedPostponed = this.postponedEvent(onStickerUpdated);
        backend.events.on(BACKEND_EVENTS.STICKER_UPDATED, (data) => {
            // using a sticker reshuffles the recent row, which must not happen under the cursor —
            // that waits for the panel to hide; faving and removing are the user's own doing right
            // there in the panel, so they land at once
            const postpone = data.type === 'recent' && data.faved;
            (postpone ? onStickerUpdatedPostponed : onStickerUpdated)(data);
        });
        backend.events.on(BACKEND_EVENTS.STICKER_SET_UPDATED, ({set, documents}) => {
            const details = backend.model.media.stickerSetDetails(set);
            if(!details.installedDate || details.masks || backend.model.media.isStickerSetEmojis(set)) return;
            const category = this.categories[set.id];
            if(!category) {
                StickersTab.renderStickerSet(this, this.stickerRenderer, set, true);
                return;
            }
            this.clearCategoryItems(category);
            category.middlewareHelper.clean();
            category.set = set;
            category.elements.title.replaceChildren(wrapEmojiText(set.title));
            category.elements.menuTabPadding.replaceChildren();
            StickersTab.fillSet(this, this.stickerRenderer, category, documents);
        });
        backend.events.on(BACKEND_EVENTS.STICKERS_DELETED, ({ id }) => {
            var _a;
            const category = this.categories[id];
            this.deleteCategory(category);
            // uninstalling may turn a deduped group set into one worth showing on its own
            (_a = this.groupSetController) === null || _a === void 0 ? void 0 : _a.update();
        });
        backend.events.on(BACKEND_EVENTS.STICKERS_TOP, this.postponedEvent((id) => {
            const category = this.categories[id];
            if (category) {
                this.positionCategory(category, true);
                this.emoticonsDropdown.addEventListener('openAfterLayout', () => {
                    this.menuOnClickResult.setActiveStatic(category);
                }, { once: true });
            }
        }));
        backend.events.on(BACKEND_EVENTS.STICKERS_ORDER, this.postponedEvent(({ type, order }) => {
            if (type !== 'stickers') {
                return;
            }
            order.forEach((id) => {
                const category = this.categories[id];
                if (category) {
                    this.positionCategory(category, false);
                }
            });
        }));
        const onStickersUpdated = ({ type, stickers }) => {
            const category = this.categories[type === 'faved' ? 'faved' : 'recent'];
            if (category) {
                onCategoryStickers(category, stickers);
            }
        };
        const onStickersUpdatedPostponed = this.postponedEvent(onStickersUpdated);
        backend.events.on(BACKEND_EVENTS.STICKERS_UPDATED, (data) => {
            const category = this.categories[data.type === 'faved' ? 'faved' : 'recent'];
            const { limit } = category || {};
            const length = limit ? Math.min(limit, data.stickers.length) : data.stickers.length;
            // a list that got shorter means something was taken out of it — clearing the recent
            // stickers, un-faving one — and the user has to see that happen; a list of the same
            // length is the reorder that follows using a sticker, which waits for the panel to hide
            const shrunk = category && length < category.items.length;
            (shrunk ? onStickersUpdated : onStickersUpdatedPostponed)(data);
        });
        backend.events.on(BACKEND_EVENTS.SESSION_CONFIG_UPDATE, () => {
            backend.session.getLimits().then(({favoriteStickers}) => {
                this.setFavedLimit(favoriteStickers);
            });
        });
        mediaSizes.addEventListener('resize', this.resizeCategories);
        this.attachHelpers({
            verifyRecent: (target) => !!findUpAsChild(target, this.categories['recent'].elements.items)
        });
        this.init = null;
    }
    deleteCategory(category) {
        const ret = super.deleteCategory(category);
        if (ret) {
            this.clearCategoryItems(category);
        }
        return ret;
    }
    clearCategoryItems(category, noUnmount) {
        if (!noUnmount)
            category.elements.items.replaceChildren();
        category.items.splice(0, Infinity).forEach(({ element }) => this.stickerRenderer.unobserveAnimated(element));
    }
    deleteSticker(category, doc, batch) {
        const item = findAndSplice(category.items, (item) => item.document.id === doc.id);
        if (item) {
            item.element.remove();
            this.stickerRenderer.unobserveAnimated(item.element);
            if (!batch) {
                this.onLocalCategoryUpdate(category);
            }
        }
    }
    unshiftSticker(category, doc, batch, idx) {
        if (idx !== undefined) {
            const i = category.items[idx];
            if (i && i.document.id === doc.id) {
                return;
            }
        }
        let item = findAndSplice(category.items, (item) => item.document.id === doc.id);
        if (!item) {
            item = {
                element: this.stickerRenderer.renderSticker(doc, undefined, undefined, category.middlewareHelper.get()),
                document: doc
            };
        }
        category.items.unshift(item);
        category.elements.items.prepend(item.element);
        // the DOM move blanks a transferred placeholder canvas - re-present
        lottieLoader.nudgePresentWithin(item.element);
        if (!batch) {
            this.spliceExceed(category);
        }
    }
    unshiftRecentSticker(doc) {
        backend.stickers.setRecentSaved({documentId: doc.id, saved: true});
    }
    deleteRecentSticker(doc) {
        backend.stickers.setRecentSaved({documentId: doc.id, saved: false});
    }
    onClosed() {
        this.setTyping(true);
    }
    onOpened() {
        this.setTyping();
        this.resizeCategories();
    }
    destroy() {
        this.stickerRenderer.destroy();
        super.destroy();
    }
    static categoryAppendStickers(tab, stickerRenderer, count, category, promise) {
        const { container } = category.elements;
        category.setCategoryItemsHeight(count);
        container.classList.remove('hide');
        return Promise.all([
            promise,
            backend.session.peekPremiumFeaturesHidden()
        ]).then(([documents, isPremiumFeaturesHidden]) => {
            const isVisible = tab.isCategoryVisible(category);
            const elements = documents.map((document) => {
                if (isPremiumFeaturesHidden && backend.model.media.stickerEffectThumb(document)) {
                    return;
                }
                const element = stickerRenderer.renderSticker(document, undefined, undefined, category.middlewareHelper.get());
                category.items.push({ document, element });
                return element;
            }).filter(Boolean);
            if (isVisible) {
                category.elements.items.append(...elements);
            }
        });
    }
    static async renderStickerSet(tab, stickerRenderer, set, prepend) {
        const category = tab.createCategory({
            stickerSet: set,
            title: wrapEmojiText(set.title),
            styles: EmoticonsTabStyles.Stickers
        });
        const promise = backend.stickers.getStickerSet(backend.model.input.stickerSetRef({kind: StickerSetRefKind.ID, stickerSet: set}));
        this.fillSet(tab, stickerRenderer, category, promise.then((stickerSet) => stickerSet.documents));
        if (prepend !== undefined) {
            tab.positionCategory(category, prepend);
        }
    }
    static fillSet(tab, stickerRenderer, category, documents) {
        const {set} = category;
        this.categoryAppendStickers(tab, stickerRenderer, set.count, category, documents);
        tab.renderStickerSetThumb({
            set,
            menuTabPadding: category.elements.menuTabPadding,
            middleware: category.middlewareHelper.get()
        });
    }
}
StickersTab._onCategoryVisibility = (category, visible) => {
    category.elements.items.replaceChildren(...(!visible ? [] : category.items.map(({ element }) => element)));
    if (visible) {
        // remounting detaches+reattaches the cells - transferred placeholder
        // canvases lose their displayed frame until the next worker commit
        lottieLoader.nudgePresentWithin(category.elements.items);
    }
};
export default StickersTab;
