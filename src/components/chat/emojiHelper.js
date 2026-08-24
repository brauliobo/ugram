var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { appendEmoji as wrapAppEmoji, getEmojiFromElement } from '@components/emoticonsDropdown/tabs/emoji';
import { ScrollableX } from '@components/scrollable';
import AutocompleteHelper from '@components/chat/autocompleteHelper';
import { CustomEmojiRendererElement } from '@lib/customEmoji/renderer';
import mediaSizes from '@helpers/mediaSizes';
import { getMiddleware } from '@helpers/middleware';
import attachStickerViewerListeners from '@components/stickerViewer';
import ListenerSetter from '@helpers/listenerSetter';
import rootScope from '@lib/rootScope';
export default class EmojiHelper extends AutocompleteHelper {
    constructor(appendTo, controller, chatInput, managers) {
        super({
            appendTo,
            controller,
            listType: 'x',
            onSelect: (target) => {
                chatInput.onEmojiSelected(getEmojiFromElement(target), true, this.emoticon);
            },
            getNavigationList: () => this.innerList
        });
        this.chatInput = chatInput;
        this.managers = managers;
        this.onStickersScroll = () => {
            // * fromController=true so the cascade in toggle() doesn't also hide the stickers panel
            if (!this.hidden) {
                this.toggle(true, true);
            }
        };
        this.container.classList.add('emoji-helper');
    }
    init() {
        this.list = document.createElement('div');
        this.list.classList.add('emoji-helper-emojis', 'super-emojis');
        this.container.append(this.list);
        this.scrollable = new ScrollableX(this.container);
        this.addEventListener('visible', () => {
            setTimeout(() => {
                this.scrollable.scrollPosition = 0;
            }, 0);
        });
    }
    renderEmojis(emojis, middleware) {
        return __awaiter(this, void 0, void 0, function* () {
            const container = this.list.cloneNode();
            const customEmojis = new Map();
            const inner = this.innerList = document.createElement('span');
            container.append(inner);
            if (!rootScope.premium) {
                emojis = emojis.filter((emoji) => this.chatInput.emoticonsDropdown.canUseEmoji(emoji, false));
            }
            emojis.forEach((emoji) => {
                const wrapped = wrapAppEmoji(emoji, true);
                inner.append(wrapped);
                if (emoji.docId) {
                    const customEmojiElement = wrapped.firstElementChild;
                    // customEmojiElement.clear(false);
                    // const customEmojiElement = CustomEmojiElement.create(document.id);
                    customEmojis.set(customEmojiElement.docId, new Set([customEmojiElement]));
                }
            });
            if (customEmojis.size) {
                const _middleware = getMiddleware();
                middleware.create().get().onClean(() => {
                    setTimeout(() => _middleware.destroy(), 500); // * fix video flick
                });
                const customEmojiRenderer = CustomEmojiRendererElement.create({
                    animationGroup: 'INLINE-HELPER',
                    customEmojiSize: mediaSizes.active.esgCustomEmoji,
                    textColor: 'primary-text-color',
                    observeResizeElement: false,
                    middleware: _middleware.get()
                });
                container.prepend(customEmojiRenderer);
                customEmojiRenderer.setDimensionsFromRect({
                    width: (emojis.length * 42) + 8,
                    height: 42
                });
                const listenerSetter = new ListenerSetter();
                middleware.onClean(() => {
                    listenerSetter.removeAll();
                    if (this.innerList === inner) {
                        this.innerList = undefined;
                    }
                });
                attachStickerViewerListeners({ listenTo: this.container, listenerSetter });
                yield customEmojiRenderer.add({
                    addCustomEmojis: customEmojis
                });
            }
            return container;
        });
    }
    render(emojis, waitForKey, middleware) {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.init) {
                if (!emojis.length) {
                    return;
                }
                this.init();
                this.init = null;
            }
            if (!emojis.length) {
                this.toggle(true);
                return;
            }
            emojis = emojis.slice(0, 80);
            const container = yield this.renderEmojis(emojis, middleware);
            if (!middleware()) {
                return;
            }
            this.list.replaceWith(container);
            this.list = container;
            this.waitForKey = waitForKey ? ['ArrowUp', 'ArrowDown'] : undefined;
            this.toggle(false);
            this.scrollable.scrollPosition = 0;
            /* window.requestAnimationFrame(() => {
              this.container.style.width = (3 * 2) + (emojis.length * 44) + 'px';
            }); */
        });
    }
    checkQuery(query, firstChar) {
        const middleware = this.getMiddleware();
        this.emoticon = undefined;
        const q = query.replace(/^:/, '');
        this.managers.appEmojiManager.prepareAndSearchEmojis({ q, addCustom: true }).then((emojis) => __awaiter(this, void 0, void 0, function* () {
            if (!middleware()) {
                return;
            }
            this.render(emojis, firstChar !== ':', middleware);
            // console.log(emojis);
        }));
    }
    // * the two helpers can both be visible. emoji helper overlays on top of the stickers helper
    // * via DOM order; we still need to hide it when the user scrolls the stickers panel so the
    // * stickers underneath the strip are reachable
    attachStickersHelper(stickersHelper) {
        this.stickersHelper = stickersHelper;
        stickersHelper.container.addEventListener('scroll', this.onStickersScroll, { passive: true, capture: true });
    }
    // * suggest custom emoji variants for a regular emoji typed right before the caret
    checkEmoticon(emoticon) {
        // * the suggestions depend on the emoticon alone, so typing 😳 after 😳 asks for the very
        // * same strip. rebuilding it would re-request the list, re-create every element and reset
        // * the scroll — keep the one that's already on screen instead
        if (this.emoticon === emoticon && !this.hidden) {
            return;
        }
        const middleware = this.getMiddleware();
        this.emoticon = emoticon;
        this.managers.appEmojiManager.searchCustomEmoji(emoticon).then((emojiList) => {
            if (!middleware()) {
                return;
            }
            let emojis = emojiList.document_id.map((docId) => ({ docId, emoji: '' }));
            // * the result is custom emoji only — drop the ones a non-premium user can't use here,
            // * otherwise render() would show an empty strip instead of hiding it
            if (!rootScope.premium) {
                emojis = emojis.filter((emoji) => this.chatInput.emoticonsDropdown.canUseEmoji(emoji, false));
            }
            this.render(emojis, true, middleware);
        });
    }
}
