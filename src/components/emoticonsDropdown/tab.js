import { EMOTICONSSTICKERGROUP, EMOJI_TEXT_COLOR } from '.';
import createStickersContextMenu from '@helpers/dom/createStickersContextMenu';
import positionElementByIndex from '@helpers/dom/positionElementByIndex';
import ListenerSetter from '@helpers/listenerSetter';
import { getMiddleware } from '@helpers/middleware';
import safeAssign from '@helpers/object/safeAssign';
import Animated from '@helpers/solid/animations';
import lottieLoader from '@lib/lottie/lottieLoader';
import { i18n } from '@lib/langPack';
import { createSignal, createMemo, createResource, createEffect, untrack } from 'solid-js';
import { render, Portal } from 'solid-js/web';
import Icon from '@components/icon';
import Scrollable, { ScrollableX } from '@components/scrollable';
import attachStickerViewerListeners from '@components/stickerViewer';
import StickersTabCategory from '@components/emoticonsDropdown/category';
import EmoticonsSearch from '@components/emoticonsDropdown/search';
import wrapStickerSetThumb from '@components/wrappers/stickerSetThumb';
import SuperStickerRenderer from '@components/emoticonsDropdown/tabs/SuperStickerRenderer';
export default class EmoticonsTabC {
    constructor(options) {
        this.mounted = false;
        this.textColor = () => {
            var _a, _b;
            return ((_b = (_a = this.emoticonsDropdown) === null || _a === void 0 ? void 0 : _a.textColor) === null || _b === void 0 ? void 0 : _b.call(_a)) || EMOJI_TEXT_COLOR;
        };
        this.resizeCategories = () => {
            for (const [container, category] of this.categoriesMap) {
                category.setCategoryItemsHeight();
            }
        };
        /**
         * Holds an event back until the panel is off screen. The check is `isDisplayed` rather than
         * `isActive`: sending closes the dropdown, which drops the `active` class right away while
         * the panel keeps fading out for another animation frame or two — an update landing in that
         * window would be seen rearranging the panel, which is exactly what postponing avoids.
         */
        this.postponedEvent = (cb) => {
            return (...args) => {
                var _a;
                if ((_a = this.emoticonsDropdown) === null || _a === void 0 ? void 0 : _a.isDisplayed()) {
                    this.postponedEvents.push({ cb, args });
                }
                else {
                    cb(...args);
                }
            };
        };
        safeAssign(this, options);
        this.categories = {};
        this.categoriesMap = new Map();
        this.categoriesByMenuTabMap = new Map();
        this.localCategories = [];
        this.postponedEvents = [];
        this.listenerSetter = new ListenerSetter();
        this.middlewareHelper = getMiddleware();
        this.container = document.createElement('div');
        this.container.classList.add('tabs-tab', 'emoticons-container');
        if (this.noMenu) {
            this.container.classList.add('no-menu');
        }
        else {
            this.createMenu();
        }
        this.content = document.createElement('div');
        this.content.classList.add('emoticons-content');
        this.container.append(...[this.menuWrapper, this.content].filter(Boolean));
        this.scrollable = new Scrollable(this.content, 'STICKERS');
        this.categoriesContainer = document.createElement('div');
        this.categoriesContainer.classList.add('emoticons-categories-container');
        if (!this.noMenu) {
            this.scrollable.container.classList.add('emoticons-will-move-up');
            this.categoriesContainer.classList.add('emoticons-will-move-down');
        }
        if (options.searchFetcher) {
            this.createSearch();
        }
        else {
            this.scrollable.append(this.categoriesContainer);
        }
    }
    createMenu() {
        this.menuWrapper = document.createElement('div');
        this.menuWrapper.classList.add('menu-wrapper', 'emoticons-menu-wrapper', 'emoticons-will-move-up');
        this.menu = document.createElement('nav');
        this.menu.className = 'menu-horizontal-div no-stripe justify-start emoticons-menu';
        this.menuWrapper.append(this.menu);
        this.menuScroll = new ScrollableX(this.menuWrapper);
    }
    createSearch() {
        const searchContainer = document.createElement('div');
        searchContainer.classList.add('emoticons-search-container');
        if (!this.noMenu)
            searchContainer.classList.add('emoticons-will-move-down');
        this.scrollable.append(searchContainer);
        this.categoriesContainer.classList.add('emoticons-has-search');
        this.disposeSearch = render(() => {
            const [query, setQuery] = createSignal('');
            const [group, setGroup] = createSignal();
            const [focused, setFocused] = createSignal(false);
            const searching = createMemo(() => !!query());
            const [loadedData, setLoadedData] = createSignal();
            const [data] = createResource(query, this.searchFetcher);
            const [groupData] = this.groupFetcher ? createResource(group, this.groupFetcher) : [];
            const [element] = createResource(() => {
                return {
                    data: loadedData(),
                    grouping: !!untrack(group),
                    searching: untrack(searching)
                };
            }, this.processSearchResult);
            const loading = this.searchNoLoader ? undefined : createMemo(() => searching() && element.loading);
            const shouldMoveSearch = createMemo(() => focused() || searching() || !!group());
            const shouldUseContainer = createMemo(() => element() || this.categoriesContainer);
            Portal({
                mount: this.scrollable.container,
                children: Animated({
                    type: 'cross-fade',
                    get children() {
                        return shouldUseContainer();
                    }
                })
            });
            createEffect(() => {
                const useData = group() ? groupData : data;
                if (useData.loading) {
                    return;
                }
                // * reading a rejected resource throws, which would abort this effect before it
                // * ever sets the data - the previous query's results would stay on screen with no
                // * spinner and no error, making every following query look like it never ran
                setLoadedData(() => useData.error === undefined ? useData() : undefined);
            });
            createEffect(() => {
                this.container.classList.toggle('is-searching', shouldMoveSearch());
            });
            return EmoticonsSearch({
                type: this.searchType,
                placeholder: this.searchPlaceholder,
                debounceTime: this.searchDebounceTime,
                verifyDebounce: this.searchVerifyDebounce,
                loading,
                onValue: setQuery,
                onFocusChange: setFocused,
                onGroup: this.groupFetcher ? setGroup : undefined,
                // categoryColor: this.textColor
                categoryColor: 'primary-text-color'
            });
        }, searchContainer);
    }
    getCategoryByContainer(container) {
        return this.categoriesMap.get(container);
    }
    getCategoryByMenuTab(menuTab) {
        return this.categoriesByMenuTabMap.get(menuTab);
    }
    createCategory({ stickerSet, id, title, isLocal, noMenuTab = !stickerSet && !id, styles }) {
        if (this.noMenu) {
            noMenuTab = true;
        }
        const categoryId = id !== null && id !== void 0 ? id : '' + (stickerSet === null || stickerSet === void 0 ? void 0 : stickerSet.id);
        const category = new StickersTabCategory({
            id: categoryId,
            title,
            overflowElement: this.content,
            getContainerSize: () => {
                let width, height;
                if (this.getContainerSize) {
                    const size = this.getContainerSize();
                    width = size.width;
                    height = size.height;
                }
                else {
                    const element = this.emoticonsDropdown.getElement();
                    const propertyWidth = element.style.getPropertyValue('--width');
                    width = propertyWidth ? parseInt(propertyWidth) : element.offsetWidth;
                    // const esgWidth = customProperties.getPropertyAsSize('esg-width');
                    // width = esgWidth === undefined ? windowSize.width : esgWidth;
                }
                return { width: width - styles.padding, height };
            },
            styles,
            noMenuTab,
            middleware: this.middlewareHelper.get()
        });
        if (styles.itemsClassName) {
            category.elements.items.classList.add(styles.itemsClassName);
        }
        const container = category.elements.container;
        container.classList.add('hide');
        if (stickerSet || id) {
            category.set = stickerSet;
            this.categories[categoryId] = category;
            this.categoriesMap.set(container, category);
            this.categoriesIntersector.observe(container);
        }
        if (!noMenuTab) {
            this.categoriesByMenuTabMap.set(category.elements.menuTab, category);
            this.menuOnClickResult.stickyIntersector.observeStickyHeaderChanges(container);
            !isLocal && category.elements.menuTab.classList.add('not-local');
        }
        return category;
    }
    positionCategory(category, prepend) {
        const { menuTab, container } = category.elements;
        const posItems = prepend ? this.localCategories.filter((category) => category.mounted).length : 0xFFFF;
        let foundMenuScroll = false;
        const posMenu = prepend ? this.localCategories.filter((category) => {
            if (category.menuScroll && !foundMenuScroll) {
                foundMenuScroll = true;
                return true;
            }
            return category.mounted && !category.menuScroll && category.elements.menuTab;
        }).length : 0xFFFF;
        positionElementByIndex(container, this.categoriesContainer, posItems);
        positionElementByIndex(menuTab, this.menu, posMenu);
        // the DOM move blanks transferred placeholder canvases inside - re-present
        lottieLoader.nudgePresentWithin(container);
    }
    isCategoryVisible(category) {
        return this.categoriesIntersector.isVisible(category.elements.container);
    }
    toggleLocalCategory(category, visible) {
        var _a;
        if (!visible) {
            (_a = category.elements.menuTab) === null || _a === void 0 ? void 0 : _a.remove();
            category.elements.container.remove();
        }
        else {
            const idx = this.localCategories.indexOf(category);
            const sliced = this.localCategories.slice(0, idx);
            let notMountedItems = 0, notMountedMenus = 0;
            sliced.forEach((category) => {
                if (!category.mounted) {
                    ++notMountedItems;
                    ++notMountedMenus;
                }
                else if (!category.elements.menuTab || category.menuScroll) {
                    ++notMountedMenus;
                }
            });
            const itemsIdx = idx - notMountedItems, menuIdx = idx - notMountedMenus;
            category.elements.menuTab && positionElementByIndex(category.elements.menuTab, this.menu, menuIdx);
            positionElementByIndex(category.elements.container, this.categoriesContainer, itemsIdx);
        }
        category.mounted = visible;
        // category.elements.container.classList.toggle('hide', !visible);
    }
    createLocalCategory({ id, title, icon, noMenuTab, styles }) {
        if (this.noMenu) {
            noMenuTab = true;
        }
        const hasId = id !== undefined;
        const category = this.createCategory({
            stickerSet: hasId ? { id } : undefined,
            title: title && i18n(title),
            isLocal: true,
            noMenuTab,
            styles
        });
        category.local = true;
        hasId && this.localCategories.push(category);
        if (category.elements.title) {
            category.elements.title.classList.add('disable-hover');
        }
        if (category.elements.menuTab) {
            if (icon) {
                category.elements.menuTab.append(Icon(icon));
            }
            category.elements.menuTabPadding.remove();
        }
        this.toggleLocalCategory(category, false);
        return category;
    }
    onLocalCategoryUpdate(category) {
        category.setCategoryItemsHeight();
        this.toggleLocalCategory(category, !!category.items.length);
    }
    deleteCategory(category) {
        var _a, _b, _c;
        if (category) {
            category.elements.container.remove();
            (_a = category.elements.menuTab) === null || _a === void 0 ? void 0 : _a.remove();
            this.categoriesIntersector.unobserve(category.elements.container);
            // mirrors the observe in createCategory; without it the sticky observer keeps
            // reporting a container that no longer resolves to a category
            (_c = (_b = this.menuOnClickResult) === null || _b === void 0 ? void 0 : _b.stickyIntersector) === null || _c === void 0 ? void 0 : _c.unobserve(category.elements.container);
            delete this.categories[category.id];
            this.categoriesMap.delete(category.elements.container);
            this.categoriesByMenuTabMap.delete(category.elements.menuTab);
            category.middlewareHelper.destroy();
            return true;
        }
        return false;
    }
    spliceExceed(category) {
        if (category.limit === undefined) {
            return false;
        }
        const { items, limit } = category;
        items.splice(limit, items.length - limit).forEach(({ element }) => {
            element.remove();
        });
        this.onLocalCategoryUpdate(category);
        return true;
    }
    init() {
        this.emoticonsDropdown && this.listenerSetter.add(this.emoticonsDropdown)('closed', () => {
            this.postponedEvents.forEach(({ cb, args }) => {
                cb(...args);
            });
            this.postponedEvents.length = 0;
        });
    }
    destroy() {
        var _a, _b, _c, _d, _e;
        this.getContainerSize = undefined;
        this.postponedEvents.length = 0;
        (_a = this.categoriesIntersector) === null || _a === void 0 ? void 0 : _a.disconnect();
        this.listenerSetter.removeAll();
        this.scrollable.destroy();
        (_b = this.menuScroll) === null || _b === void 0 ? void 0 : _b.destroy();
        (_d = (_c = this.menuOnClickResult) === null || _c === void 0 ? void 0 : _c.stickyIntersector) === null || _d === void 0 ? void 0 : _d.disconnect();
        this.middlewareHelper.destroy();
        (_e = this.disposeSearch) === null || _e === void 0 ? void 0 : _e.call(this);
    }
    attachHelpers({ getTextColor, verifyRecent, canHaveEmojiTimer, isGif, onContextMenu } = {}) {
        attachStickerViewerListeners({
            additionalClass: this.additionalStickerViewerClass,
            listenTo: this.content,
            listenerSetter: this.listenerSetter,
            getTextColor
        });
        const type = 'menu';
        this.emoticonsDropdown && createStickersContextMenu({
            listenTo: this.content,
            chatInput: this.emoticonsDropdown.chatInput,
            verifyRecent,
            isEmojis: !!getTextColor,
            isGif,
            canHaveEmojiTimer,
            canViewPack: true,
            onContextMenu,
            onOpen: () => {
                this.emoticonsDropdown.setIgnoreMouseOut(type, true);
            },
            onClose: () => {
                this.emoticonsDropdown.setIgnoreMouseOut(type, false);
            }
        });
    }
    get animationGroup() {
        var _a;
        return ((_a = this.emoticonsDropdown) === null || _a === void 0 ? void 0 : _a.animationGroup) || EMOTICONSSTICKERGROUP;
    }
    // * common methods for tabs
    renderStickerSetThumb({ set, menuTabPadding, middleware, textColor }) {
        var _a;
        wrapStickerSetThumb({
            set,
            container: menuTabPadding,
            group: this.animationGroup,
            lazyLoadQueue: (_a = this.emoticonsDropdown) === null || _a === void 0 ? void 0 : _a.lazyLoadQueue,
            width: 32,
            height: 32,
            autoplay: false,
            textColor,
            middleware
        });
    }
    createStickerRenderer() {
        const superStickerRenderer = new SuperStickerRenderer({
            regularLazyLoadQueue: this.emoticonsDropdown.lazyLoadQueue,
            group: this.animationGroup,
            managers: this.managers,
            intersectionObserverInit: this.emoticonsDropdown.intersectionOptions
        });
        const rendererLazyLoadQueue = superStickerRenderer.lazyLoadQueue;
        this.emoticonsDropdown.addLazyLoadQueueRepeat(rendererLazyLoadQueue, superStickerRenderer.processInvisible, this.middlewareHelper.get());
        return superStickerRenderer;
    }
}
