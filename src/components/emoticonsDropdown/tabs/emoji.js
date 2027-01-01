import {EmoticonsDropdown} from '..';
import cancelEvent from '@helpers/dom/cancelEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import {fastRaf} from '@helpers/schedulers';
import pause from '@helpers/schedulers/pause';
import appImManager from '@lib/appImManager';
import {i18n} from '@lib/langPack';
import {emojiFromCodePoints} from '@vendor/emoji';
import {putPreloader} from '@components/putPreloader';
import {ScrollableX} from '@components/scrollable';
import IS_EMOJI_SUPPORTED from '@environment/emojiSupport';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import VisibilityIntersector from '@components/visibilityIntersector';
import mediaSizes from '@helpers/mediaSizes';
import findAndSplice from '@helpers/array/findAndSplice';
import findAndSpliceAll from '@helpers/array/findAndSpliceAll';
import positionElementByIndex from '@helpers/dom/positionElementByIndex';
import showStickersPopup from '@components/popups/stickers';
import {hideToast, toastNew} from '@components/toast';
import safeAssign from '@helpers/object/safeAssign';
import liteMode from '@helpers/liteMode';
import {CustomEmojiRendererElement} from '@lib/customEmoji/renderer';
import Icon from '@components/icon';
import anchorCallback from '@helpers/dom/anchorCallback';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import {EmoticonsTabStyles} from '@components/emoticonsDropdown/category';
import EmoticonsTabC from '@components/emoticonsDropdown/tab';
import flatten from '@helpers/array/flatten';
import StickersTab from '@components/emoticonsDropdown/tabs/stickers';
import {GROUP_SET_CATEGORY_ID} from '@components/emoticonsDropdown/groupSet';
import {PAID_REACTION_EMOJI_DOCID} from '@lib/customEmoji/constants';
import {getEmojiSkinTone, getEmojiSkinToneVariants} from '@helpers/emojiSkinTone';
import showEmojiTonePicker from '@components/emoticonsDropdown/emojiTonePicker';
import {
  appendEmoji,
  CUSTOM_EMOJI_RECENT_CATEGORY,
  CUSTOM_EMOJI_RECENT_ID,
  EMOJI_CATEGORIES,
  EMOJI_ELEMENT_SIZE,
  EMOJI_RECENT_CATEGORY,
  EMOJI_RECENT_ID,
  getEmojiFromElement,
  prepareEmojiCategories,
  RECENT_MAX_LENGTH
} from '@components/emoticonsDropdown/tabs/emoji/helpers';
import {
  initEmojiGroupSet,
  onEmojiPeerChanged,
  renderEmojiGroupSet,
  repositionEmojiGroupSet,
  scrollToEmojiGroupSet
} from '@components/emoticonsDropdown/tabs/emoji/groupSet';
import backend, {BACKEND_EVENTS} from '@backend';
import {EmojiGroupKind, StickerSetRefKind} from '@backend/model';
import {NULL_PEER_ID} from '@backend/constants';

export {appendEmoji, getEmojiFromElement, EMOJI_ELEMENT_SIZE};

export default class EmojiTab extends EmoticonsTabC {
  constructor(options) {
    let instance;
    super({
      noMenu: options.noPacks,
      additionalStickerViewerClass: options.additionalStickerViewerClass,
      searchFetcher: options.noSearch ? undefined : async(value) => {
        if(!value) {
          return {emojis: []};
        }
        if(options.searchFetcher) {
          return options.searchFetcher(value);
        }
        return {
          emojis: await backend.stickers.searchEmojis({
            q: value,
            limit: Infinity,
            minChars: 1,
            addCustom: true
          })
        };
      },
      groupFetcher: options.noSearchGroups ? undefined : options.groupFetcher ? options.groupFetcher : async(group) => {
        if(backend.model.peer.emojiGroupKind(group) !== EmojiGroupKind.REGULAR) {
          return {emojis: []};
        }
        if(options.groupFetcher) {
          return options.groupFetcher(group);
        }
        const emojiList = await backend.stickers.searchCustomEmoji(group.emoticons.join(''));
        const emojis = [
          ...backend.model.media.customEmojiIds(emojiList).map((docId) => ({docId, emoji: ''})),
          ...group.emoticons.map((emoji) => ({emoji}))
        ];
        return {emojis};
      },
      processSearchResult: async({data, searching, grouping}) => {
        const {emojis, localStickerSet} = data || {};
        if(!emojis || (!searching && !grouping)) {
          return;
        }
        if(!emojis.length && !localStickerSet) {
          const span = i18n('NoEmojiFound');
          span.classList.add('emoticons-not-found');
          return span;
        }
        const container = instance.categoriesContainer.cloneNode(false);
        const category = instance.createCategory({styles: EmoticonsTabStyles.Emoji});
        instance.createEmojiRendererForCategory(category);
        for(const emoji of emojis) {
          instance.addEmojiToCategory({
            category,
            emoji,
            batch: true
          });
        }
        category.setCategoryItemsHeight(emojis.length);
        category.elements.container.style.paddingTop = '.5rem';
        category.elements.container.classList.remove('hide');
        instance._onCategoryVisibility(category, true);
        const renderedCategories = [category];
        if(localStickerSet) {
          const localCategory = instance.renderLocalStickerSet(localStickerSet);
          renderedCategories.push(localCategory);
        }
        container.append(...renderedCategories.map((cat) => cat.elements.container));
        return {
          cleanup: () => {
            renderedCategories.forEach((cat) => {
              cat.middlewareHelper.destroy();
            });
          },
          element: container
        };
      },
      searchNoLoader: true,
      searchPlaceholder: 'SearchEmoji',
      searchType: 'emoji'
    });
    instance = this;

    this.onCategoryVisibility = ({target, visible}) => {
      const category = this.categoriesMap.get(target);
      if(!category) {
        return;
      }
      this._onCategoryVisibility(category, visible);
    };

    this.onContextMenu = (event) => {
      const target = findUpClassName(event.target, 'super-emoji');
      const emoji = target && getEmojiFromElement(target.firstElementChild);
      if(!emoji || emoji.docId) {
        return;
      }
      const toneVariants = getEmojiSkinToneVariants(emoji.emoji);
      if(!toneVariants) {
        return;
      }
      const {baseEmoji, variants} = toneVariants;
      const picker = showEmojiTonePicker({
        event,
        variants,
        selectedTone: this.emojiVariants[baseEmoji] ?? getEmojiSkinTone(emoji.emoji),
        renderEmoji: (itemEmoji) => appendEmoji({emoji: itemEmoji}),
        onSelect: (tone) => {
          this.applyEmojiVariant(baseEmoji, tone);
          backend.stickers.saveEmojiVariant(baseEmoji, tone);
        }
      });
      this.emoticonsDropdown?.setIgnoreMouseOut('tooltip', true);
      return {
        cleanup: () => {
          picker.cleanup();
          this.emoticonsDropdown?.setIgnoreMouseOut('tooltip', false);
        },
        onMenuOpen: picker.show
      };
    };

    this.onContentClick = (e) => {
      const {target} = e;
      const container = findUpClassName(target, 'emoji-category');
      if(!container) {
        return;
      }
      cancelEvent(e);
      const category = this.categoriesMap.get(container);
      if(!category) {
        const sticker = findUpClassName(target, 'super-sticker');
        if(sticker) {
          this.onClick?.({
            emoji: '',
            docId: sticker.dataset.docId,
            element: sticker
          });
          return;
        }
      }
      if(findUpClassName(target, 'category-title')) {
        if(category.local) {
          return;
        }
        showStickersPopup(backend.model.input.stickerSetRef({kind: StickerSetRefKind.ID, stickerSet: category.set}), true, this.emoticonsDropdown.chatInput);
        return;
      }
      const emoji = getEmojiFromElement(target);
      if(!emoji || !this.canUseEmoji(emoji, category, true)) {
        return;
      }
      if(this.onClick) {
        this.onClick(Object.assign(Object.assign({}, emoji), {
          element: findUpClassName(target, 'super-emoji').firstElementChild
        }));
      } else {
        this.emoticonsDropdown.chatInput.onEmojiSelected(emoji, false);
      }
      if(IS_TOUCH_SUPPORTED) {
        blurActiveElement();
      }
    };

    safeAssign(this, options);
    this.container.classList.add('emoji-padding');
    this.content.id = 'content-emoji';
    this.activeElements = [];
    this.freeCustomEmoji ??= new Set();
    this.emojiVariants = {};
  }

  materializeCategory(category) {
    if(!category?.pendingUnified?.length) {
      return;
    }
    const pending = category.pendingUnified;
    category.pendingUnified = undefined;
    category.pendingCount = 0;
    for(let i = 0; i < pending.length; ++i) {
      const unified = pending[i];
      if(!unified) {
        continue;
      }
      const emoji = emojiFromCodePoints(unified);
      this.addEmojiToCategory({
        category,
        emoji: {emoji},
        batch: true
      });
    }
  }

  _onCategoryVisibility(category, visible) {
    if(visible) {
      this.materializeCategory(category);
    }
    const renderer = category.elements.renderer;
    const newChildren = [];
    if(renderer) {
      newChildren.push(renderer);
      const customEmojis = new Map();
      if(visible) {
        newChildren.push(...category.items.map(({docId, element}) => {
          if(!docId) {
            return element;
          }
          const customEmojiElement = element.firstElementChild;
          customEmojiElement.clear(false);
          customEmojis.set(customEmojiElement.docId, new Set([customEmojiElement]));
          return element;
        }));
        renderer.add({addCustomEmojis: customEmojis});
      } else {
        renderer.clearCanvas();
        renderer.middlewareHelper.clean();
      }
    } else if(visible) {
      newChildren.push(...category.items.map(({element}) => element));
    }
    category.elements.items.replaceChildren(...newChildren);
    if(visible && this.nativeEmojiFadeReady) {
      this.fadeInNativeEmojis(newChildren);
    }
    if(renderer && !visible) {
      const customEmojis = new Map();
      category.items.forEach(({docId, element}) => {
        if(!docId) {
          return;
        }
        const customEmojiElement = element.firstElementChild;
        customEmojiElement.clear();
        customEmojis.set(customEmojiElement.docId, new Set([customEmojiElement]));
      });
      renderer.add({
        addCustomEmojis: customEmojis,
        onlyThumb: true
      });
    }
  }

  fadeInNativeEmojis(parents) {
    const natives = [];
    for(const parent of parents) {
      const child = parent.firstElementChild;
      if(child?.classList.contains('emoji-native')) {
        natives.push(child);
      }
    }
    if(!natives.length) {
      return;
    }
    natives.forEach((el) => {
      el.style.opacity = '0';
    });
    fastRaf(() => natives.forEach((el) => {
      el.style.opacity = '';
    }));
  }

  destroy() {
    super.destroy();
    this.menuInnerScroll?.destroy();
  }

  init() {
    super.init();
    this.init = undefined;
    const intersectionOptions = {
      root: this.isStandalone ? this.content : this.emoticonsDropdown.getElement()
    };
    this.categoriesIntersector = new VisibilityIntersector(this.onCategoryVisibility, intersectionOptions);
    if(this.menu) {
      this.menuOnClickResult = EmoticonsDropdown.menuOnClick(
        this,
        this.menu,
        this.scrollable,
        this.menuScroll,
        undefined,
        this.listenerSetter
      );
    }
    const preloader = putPreloader(this.content, true);
    let innerScrollWrapper;
    if(!this.isStandalone && this.menu) {
      const x = this.menuInnerScroll = new ScrollableX(undefined);
      x.container.classList.add('menu-horizontal-inner-scroll');
      innerScrollWrapper = document.createElement('div');
      innerScrollWrapper.classList.add('menu-horizontal-inner');
      innerScrollWrapper.append(x.container);
    }
    let preparedMap;
    if(!this.noRegularEmoji) {
      preparedMap = prepareEmojiCategories();
    } else {
      prepareEmojiCategories();
      preparedMap = new Map([
        [[CUSTOM_EMOJI_RECENT_CATEGORY[0], 'recent'], []]
      ]);
      if(this.menu) {
        preparedMap.set([EMOJI_RECENT_CATEGORY[0], ''], []);
      }
    }
    preparedMap.forEach((emojis, [titleLangPackKey, icon]) => {
      const category = this.createLocalCategory({
        id: titleLangPackKey,
        title: titleLangPackKey,
        icon,
        noMenuTab: !icon,
        styles: EmoticonsTabStyles.Emoji
      });
      category.elements.container.classList.remove('hide');
      if(emojis.length) {
        // Defer building ~1,800 emoji DOM nodes until each category scrolls into view.
        const dense = emojis.filter(Boolean);
        category.pendingUnified = dense;
        category.pendingCount = dense.length;
      }
    });
    const mainSetsResult = this.mainSets?.();
    const promise = Promise.all([
      !this.preloaderDelay ? undefined : pause(this.preloaderDelay),
      !this.noRegularEmoji && backend.stickers.getRecentEmojis('native'),
      !this.isStandalone && backend.stickers.getRecentEmojis('custom'),
      !this.noPacks && Promise.resolve(backend.session.peekPremiumFeaturesHidden()).then((isPremiumPurchaseHidden) => {
        return isPremiumPurchaseHidden ? undefined : backend.stickers.getInstalledCustomEmojiSets();
      }),
      mainSetsResult && Promise.all(Array.isArray(mainSetsResult) ? mainSetsResult : [mainSetsResult]),
      this.additionalSets?.(),
      this.additionalLocalStickerSet?.(),
      !this.noRegularEmoji && backend.stickers.getEmojiVariants()
    ]).then(([_, recent, recentCustom, sets, mainSets, additionalSets, additionalLocalStickerSet, emojiVariants]) => {
      this.emojiVariants = Object.assign({}, emojiVariants);
      this.applySavedEmojiVariants();
      preloader.remove();
      if(IS_EMOJI_SUPPORTED && liteMode.isAvailable('animations')) {
        this.nativeEmojiFadeReady = true;
        for(const category of this.categoriesMap.values()) {
          if(this.isCategoryVisible(category)) {
            this.fadeInNativeEmojis(Array.from(category.elements.items.children));
          }
        }
      }
      const docIdsToCustomEmoji = (docIds) => docIds.map((docId) => ({emoji: '', docId}));
      let recentEmojis;
      let recentCustomEmojis;
      if(mainSets) {
        recentCustomEmojis = docIdsToCustomEmoji(mainSets[0]);
        if(mainSets[1]) {
          recentEmojis = docIdsToCustomEmoji(mainSets[1]);
        }
      }
      if(!recentEmojis && recent) {
        recentEmojis = recent.map((emoji) => ({emoji}));
      }
      if(!recentCustomEmojis && recentCustom) {
        recentCustomEmojis = docIdsToCustomEmoji(recentCustom);
      }
      const recentCategory = this.categories[EMOJI_RECENT_ID];
      const recentCustomCategory = this.categories[CUSTOM_EMOJI_RECENT_ID];
      if(!this.noRegularEmoji) {
        if(recentCategory) {
          recentCategory.limit = RECENT_MAX_LENGTH;
        }
        if(recentCustomCategory) {
          recentCustomCategory.limit = RECENT_MAX_LENGTH;
        }
        if(recentEmojis && recentEmojis.length > RECENT_MAX_LENGTH) {
          recentEmojis = recentEmojis.slice(0, RECENT_MAX_LENGTH);
        }
        if(recentCustomEmojis && recentCustomEmojis.length > RECENT_MAX_LENGTH) {
          recentCustomEmojis = recentCustomEmojis.slice(0, RECENT_MAX_LENGTH);
        }
      }
      if(recentCategory) {
        this.createEmojiRendererForCategory(recentCategory);
        if(recentEmojis?.length) {
          for(const emoji of recentEmojis) {
            this.addEmojiToCategory({
              category: recentCategory,
              emoji,
              batch: true
            });
          }
        }
      }
      if(recentCustomCategory) {
        this.createEmojiRendererForCategory(recentCustomCategory);
        if(recentCustomEmojis?.length) {
          for(const emoji of recentCustomEmojis) {
            this.addEmojiToCategory({
              category: recentCustomCategory,
              emoji,
              batch: true
            });
          }
        }
        recentCustomCategory.elements.container.style.paddingTop = '.5rem';
        if(this.noMenu) {
          recentCustomCategory.elements.container.style.paddingBottom = '.5rem';
        }
      }
      EMOJI_CATEGORIES.forEach(([id]) => {
        const category = this.categories[id];
        if(!category) {
          return;
        }
        this.toggleLocalCategory(category, !!(category.items.length || category.pendingCount));
        if(id !== EMOJI_RECENT_ID && id !== CUSTOM_EMOJI_RECENT_ID) {
          category.menuScroll = this.menuInnerScroll;
          this.menuInnerScroll?.append(category.elements.menuTab);
        }
      });
      this.resizeCategories();
      if(recentCategory && innerScrollWrapper && recentCategory.elements.menuTab) {
        recentCategory.elements.menuTab.after(innerScrollWrapper);
      }
      flatten([sets?.sets, additionalSets].filter(Boolean)).forEach((set) => {
        this.renderEmojiSet(set);
      });
      if(additionalLocalStickerSet) {
        const category = this.renderLocalStickerSet(additionalLocalStickerSet);
        this.categoriesContainer.append(category.elements.container);
      }
      this.continueInit();
    });

    attachClickEvent(this.content, this.onContentClick, {listenerSetter: this.listenerSetter});
    const recentCategory = this.categories[EMOJI_RECENT_ID];
    const recentCustomCategory = this.categories[CUSTOM_EMOJI_RECENT_ID];
    this.attachHelpers({
      getTextColor: this.textColor,
      verifyRecent: (target) => !!(
        findUpAsChild(target, recentCustomCategory.elements.items) ||
        findUpAsChild(target, recentCategory.elements.items)
      ),
      canHaveEmojiTimer: this.canHaveEmojiTimer,
      onContextMenu: this.onContextMenu
    });
    return this.initPromise = promise;
  }

  renderLocalStickerSet(localStickerSet) {
    this.stickerRenderer ??= this.createStickerRenderer();
    const category = this.createLocalCategory({
      title: localStickerSet.title,
      styles: EmoticonsTabStyles.Stickers,
      noMenuTab: true
    });
    StickersTab.categoryAppendStickers(
      this,
      this.stickerRenderer,
      localStickerSet.stickers.length,
      category,
      localStickerSet.stickers
    ).then(() => {
      StickersTab._onCategoryVisibility(category, true);
    });
    category.elements.container.style.paddingBottom = (EmoticonsTabStyles.Stickers.padding / 2) + 'px';
    return category;
  }

  continueInit() {
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.PREMIUM_TOGGLE, () => {
      this.toggleCustomCategory();
    }));
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.STICKERS_TOP, this.postponedEvent((id) => {
      const category = this.categories[id];
      if(!category) {
        return;
      }
      this.positionCategory(category, true);
      this.listenerSetter.add(this.emoticonsDropdown)('openAfterLayout', () => {
        this.menuOnClickResult.setActiveStatic(category);
      }, {once: true});
    })));
    const toggleRenderers = (ignore) => {
      for(const id in this.categories) {
        const category = this.categories[id];
        const renderer = category.elements.renderer;
        if(renderer) {
          renderer.ignoreSettingDimensions = ignore;
          if(!ignore) {
            renderer.setDimensionsFromRect(undefined, true);
          }
        }
      }
    };
    !this.isStandalone && this.listenerSetter.add(this.emoticonsDropdown)('opened', () => {
      toggleRenderers(false);
    });
    !this.isStandalone && this.listenerSetter.add(this.emoticonsDropdown)('close', () => {
      toggleRenderers(true);
    });
    this.initGroupSet();
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.STICKERS_INSTALLED, (set) => {
      if(!this.categories[set.id] && backend.model.media.isStickerSetEmojis(set)) {
        this.renderEmojiSet(set, true);
        this.repositionGroupSet();
        this.groupSetController?.update();
      }
    }));
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.STICKERS_DELETED, (set) => {
      const category = this.categories[set.id];
      if(this.deleteCategory(category)) {
        const {renderer} = category.elements;
        if(renderer) {
          renderer.middlewareHelper.clean();
        }
      }
      this.groupSetController?.update();
    }));
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.EMOJI_VARIANT, ({baseEmoji, tone}) => {
      this.applyEmojiVariant(baseEmoji, tone);
    }));
    const onEmojiRecent = ({emoji, deleted}) => {
      const category = this.categories[emoji.docId ? CUSTOM_EMOJI_RECENT_ID : EMOJI_RECENT_ID];
      if(!category) {
        return;
      }
      const toneVariants = !emoji.docId && getEmojiSkinToneVariants(emoji.emoji);
      const verify = emoji.docId ?
        (item) => item.docId === emoji.docId :
        toneVariants ?
          (item) => item.baseEmoji === toneVariants.baseEmoji :
          (item) => item.emoji === emoji.emoji;
      const found = findAndSplice(category.items, verify);
      if(deleted) {
        findAndSpliceAll(this.postponedEvents, (event) => {
          if(event.cb !== onEmojiRecent) {
            return false;
          }
          const other = event.args[0].emoji;
          return emoji.docId ? other.docId === emoji.docId : other.emoji === emoji.emoji;
        });
        if(!found) {
          return;
        }
        found.element.remove();
        if(this.isCategoryVisible(category)) {
          this.onLocalCategoryUpdate(category);
        }
      } else if(found) {
        category.items.unshift(found);
        if(this.isCategoryVisible(category)) {
          const {renderer} = category.elements;
          positionElementByIndex(found.element, category.elements.items, renderer ? 1 : 0, -1);
          renderer?.forceRender();
        }
      } else {
        this.addEmojiToCategory({
          category,
          emoji,
          batch: false,
          prepend: true
        });
      }
      if(this.closeScrollTop === 0) {
        this.menuOnClickResult.setActive(emoji.docId ? this.categories[EMOJI_RECENT_ID] : category);
      }
    };
    const onEmojiRecentPostponed = this.postponedEvent(onEmojiRecent);
    !this.noRegularEmoji && this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.EMOJI_RECENT, (data) => {
      (data.deleted ? onEmojiRecent : onEmojiRecentPostponed)(data);
    }));
    this.toggleCustomCategory();
    this.menuOnClickResult?.setActive([
      this.categories[EMOJI_RECENT_ID],
      this.categories[CUSTOM_EMOJI_RECENT_ID]
    ].find((category) => !!category.elements.menuTab));
    this.onReady?.();
  }

  get peerId() {
    return (this.emoticonsDropdown ? this.emoticonsDropdown.chatInput?.chat?.peerId : NULL_PEER_ID) ?? NULL_PEER_ID;
  }

  getCustomCategory() {
    return this.categories[CUSTOM_EMOJI_RECENT_ID];
  }

  toggleCustomCategory() {
    const category = this.categories[CUSTOM_EMOJI_RECENT_ID];
    const hasPremium = backend.session.peekPremium() || this.peerId === backend.session.peekMyId() || !!this.mainSets;
    const canSeeCustomCategory = hasPremium || this.isStandalone;
    super.toggleLocalCategory(category, !!category.items.length && canSeeCustomCategory);
    this.content.classList.toggle('has-premium', hasPremium);
  }

  toggleLocalCategory(category, visible) {
    if(category.id === CUSTOM_EMOJI_RECENT_ID) {
      this.toggleCustomCategory();
      return;
    }
    super.toggleLocalCategory(category, visible);
  }

  initGroupSet() {
    initEmojiGroupSet(this);
  }

  onPeerChanged() {
    onEmojiPeerChanged(this);
  }

  scrollToGroupSet() {
    scrollToEmojiGroupSet(this);
  }

  repositionGroupSet() {
    repositionEmojiGroupSet(this);
  }

  renderGroupSet(state) {
    renderEmojiGroupSet(this, state);
  }

  renderEmojiSet(set, prepend, isGroupSet) {
    const category = this.createCategory({
      stickerSet: set,
      id: isGroupSet ? GROUP_SET_CATEGORY_ID : undefined,
      title: wrapEmojiText(set.title),
      styles: EmoticonsTabStyles.Emoji
    });
    this.positionCategory(category, prepend);
    const {container, menuTabPadding} = category.elements;
    category.elements.items.classList.add('not-local');
    if(!isGroupSet) {
      category.elements.container.classList.add('is-premium-set');
      category.elements.title.prepend(Icon('premium_lock', 'category-title-lock'));
    }
    this.createEmojiRendererForCategory(category);
    category.setCategoryItemsHeight(set.count);
    container.classList.remove('hide');
    const promise = backend.stickers.getStickerSet(backend.model.input.stickerSetRef({kind: StickerSetRefKind.ID, stickerSet: set}));
    promise.then(({documents}) => {
      if(isGroupSet) {
        documents.forEach((doc) => this.freeCustomEmoji.add(doc.id));
      }
      documents.forEach((doc) => {
        this.addEmojiToCategory({
          category,
          emoji: {docId: doc.id, emoji: doc.stickerEmojiRaw},
          batch: true
        });
      });
      this.onCategoryVisibility({target: category.elements.container, visible: this.isCategoryVisible(category)});
    });
    this.renderStickerSetThumb({
      set,
      menuTabPadding,
      middleware: category.middlewareHelper.get(),
      textColor: this.textColor
    });
    return category;
  }

  createEmojiRendererForCategory(category) {
    const middleware = category.middlewareHelper.get();
    const renderer = CustomEmojiRendererElement.create({
      animationGroup: this.animationGroup,
      customEmojiSize: mediaSizes.active.esgCustomEmoji,
      textColor: this.textColor,
      middleware
    });
    category.elements.renderer = renderer;
    category.elements.items.append(renderer);
  }

  updateEmojiItemTone(item, tone) {
    const toneVariants = item.baseEmoji && getEmojiSkinToneVariants(item.baseEmoji);
    if(!toneVariants) {
      return;
    }
    const emoji = toneVariants.variants[tone];
    if(item.emoji === emoji) {
      return;
    }
    item.emoji = emoji;
    const renderedEmoji = appendEmoji({emoji});
    item.element.replaceChildren(...Array.from(renderedEmoji.childNodes));
  }

  applySavedEmojiVariants() {
    this.categoriesMap.forEach((category) => {
      category.items.forEach((item) => {
        const tone = item.baseEmoji && this.emojiVariants[item.baseEmoji];
        if(tone !== undefined) {
          this.updateEmojiItemTone(item, tone);
        }
      });
    });
  }

  applyEmojiVariant(baseEmoji, tone) {
    this.emojiVariants[baseEmoji] = tone;
    this.categoriesMap.forEach((category) => {
      category.items.forEach((item) => {
        if(item.baseEmoji === baseEmoji) {
          this.updateEmojiItemTone(item, tone);
        }
      });
    });
  }

  addEmojiToCategory(options) {
    const {category, batch, prepend} = options;
    let {emoji} = options;
    let element = options.element;
    let baseEmoji;
    if(emoji && !emoji.docId) {
      const toneVariants = getEmojiSkinToneVariants(emoji.emoji);
      if(toneVariants) {
        baseEmoji = toneVariants.baseEmoji;
        const tone = this.emojiVariants[baseEmoji] ?? getEmojiSkinTone(emoji.emoji);
        emoji = Object.assign(Object.assign({}, emoji), {emoji: toneVariants.variants[tone]});
      }
    }
    if(element) {
      const spanEmoji = document.createElement('span');
      spanEmoji.classList.add('super-emoji');
      spanEmoji.append(element);
      element = spanEmoji;
    } else {
      element = appendEmoji(emoji);
      if(this.showLocks && !this.canUseEmoji(emoji, category)) {
        element.append(Icon('premium_lock', 'premium-sticker-lock'));
      }
    }
    const item = Object.assign(Object.assign({}, (emoji || {emoji: undefined})), {
      baseEmoji,
      element
    });
    if(options.active || (this.activeEmoji && (item.docId ?
      this.activeEmoji.docId === item.docId :
      this.activeEmoji.emoji === item.emoji))) {
      this.activeElements.push(item);
      element.classList.add('active');
    }
    category.items[prepend ? 'unshift' : 'push'](item);
    if(!batch && !this.spliceExceed(category)) {
      this.onLocalCategoryUpdate(category);
    }
  }

  canUseEmoji(emoji, category, showToast) {
    if(emoji.docId === PAID_REACTION_EMOJI_DOCID) {
      return true;
    }
    if(emoji.docId &&
      !backend.session.peekPremium() &&
      (this.isStandalone && category ? category.id !== CUSTOM_EMOJI_RECENT_ID : this.peerId !== backend.session.peekMyId()) &&
      !this.freeCustomEmoji.has(emoji.docId) &&
      !this.canUsePremiumEmojiAlways) {
      if(showToast) {
        const a = anchorCallback(() => {
          hideToast();
          appImManager.openPremiumBot();
        });
        toastNew({
          langPackKey: 'CustomEmoji.PremiumAlert',
          langPackArguments: [a]
        });
      }
      return false;
    }
    return true;
  }

  setActive(emoji) {
    if(emoji === this.activeEmoji ||
      (emoji?.docId ? emoji.docId === this.activeEmoji?.docId : emoji?.emoji === this.activeEmoji?.emoji)) {
      return;
    }
    this.activeEmoji = emoji;
    this.activeElements.forEach((item) => {
      item.element.classList.remove('active');
    });
    this.activeElements.length = 0;
    this.categoriesMap.forEach((category) => {
      category.items.forEach((item) => {
        if(emoji.docId ? item.docId === emoji.docId : item.emoji === emoji.emoji) {
          item.element.classList.add('active');
          this.activeElements.push(item);
        }
      });
    });
  }

  onClose() {
    this.closeScrollTop = this.scrollable.scrollPosition;
  }
}
