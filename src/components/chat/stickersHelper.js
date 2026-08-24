var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import ListenerSetter from '@helpers/listenerSetter';
import mediaSizes from '@helpers/mediaSizes';
import preloadAnimatedEmojiSticker from '@helpers/preloadAnimatedEmojiSticker';
import rootScope from '@lib/rootScope';
import SuperStickerRenderer from '@components/emoticonsDropdown/tabs/SuperStickerRenderer';
import LazyLoadQueue from '@components/lazyLoadQueue';
import Scrollable from '@components/scrollable';
import attachStickerViewerListeners from '@components/stickerViewer';
import AutocompleteHelper from '@components/chat/autocompleteHelper';
export default class StickersHelper extends AutocompleteHelper {
    constructor(appendTo, controller, chat, managers) {
        super({
            appendTo,
            controller,
            listType: 'xy',
            onSelect: (target) => __awaiter(this, void 0, void 0, function* () {
                return !(yield this.chat.input.emoticonsDropdown.onMediaClick({ target }, true));
            }),
            waitForKey: ['ArrowUp', 'ArrowDown']
        });
        this.chat = chat;
        this.managers = managers;
        this.container.classList.add('stickers-helper');
        this.addEventListener('visible', () => {
            setTimeout(() => {
                this.scrollable.scrollPosition = 0;
            }, 0);
            rootScope.dispatchEvent('choosing_sticker', true);
        });
        this.addEventListener('hidden', () => {
            if (this.onChangeScreen) {
                mediaSizes.removeEventListener('changeScreen', this.onChangeScreen);
                this.onChangeScreen = undefined;
                this.listenerSetter.removeAll();
                this.listenerSetter = undefined;
            }
            rootScope.dispatchEvent('choosing_sticker', false);
        });
    }
    checkEmoticon(emoticon) {
        const middleware = this.getMiddleware();
        preloadAnimatedEmojiSticker(emoticon);
        this.managers.appStickersManager.getStickersByEmoticon({
            emoticon,
            includeOurStickers: true,
            includeServerStickers: this.chat.appSettings.stickers.suggest === 'all'
        }).then((stickers) => {
            if (!middleware()) {
                return;
            }
            if (this.init) {
                this.init();
                this.init = null;
            }
            const container = this.list.cloneNode();
            let ready;
            if (stickers.length) {
                const lazyLoadQueue = new LazyLoadQueue();
                const superStickerRenderer = new SuperStickerRenderer({
                    regularLazyLoadQueue: lazyLoadQueue,
                    group: this.chat.animationGroup,
                    managers: this.managers
                });
                ready = new Promise((resolve) => {
                    const promises = [];
                    stickers.forEach((sticker) => {
                        container.append(superStickerRenderer.renderSticker(sticker, undefined, promises));
                    });
                    Promise.all(promises).finally(resolve);
                });
                middleware.onClean(() => {
                    lazyLoadQueue.clear();
                    setTimeout(() => superStickerRenderer.destroy(), 500); // * fix video flick
                });
            }
            else {
                ready = Promise.resolve();
            }
            ready.then(() => {
                this.list.replaceWith(container);
                this.list = container;
                if (!this.onChangeScreen) {
                    this.onChangeScreen = () => {
                        const width = (this.list.childElementCount * mediaSizes.active.esgSticker.width) + (this.list.childElementCount - 1 * 1);
                        this.list.style.width = width + 'px';
                    };
                    mediaSizes.addEventListener('changeScreen', this.onChangeScreen);
                    this.listenerSetter = new ListenerSetter();
                    attachStickerViewerListeners({ listenTo: this.container, listenerSetter: this.listenerSetter });
                }
                this.onChangeScreen();
                this.toggle(!stickers.length);
                this.scrollable.scrollPosition = 0;
            });
        });
    }
    init() {
        this.list = document.createElement('div');
        this.list.classList.add('stickers-helper-stickers', 'super-stickers');
        this.container.append(this.list);
        this.scrollable = new Scrollable(this.container);
    }
}
