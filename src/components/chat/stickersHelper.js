import ListenerSetter from '@helpers/listenerSetter';
import mediaSizes from '@helpers/mediaSizes';
import preloadAnimatedEmojiSticker from '@helpers/preloadAnimatedEmojiSticker';
import rootScope from '@lib/rootScope';
import SuperStickerRenderer from '@components/emoticonsDropdown/tabs/SuperStickerRenderer';
import LazyLoadQueue from '@components/lazyLoadQueue';
import Scrollable from '@components/scrollable';
import attachStickerViewerListeners from '@components/stickerViewer';
import AutocompleteHelper from '@components/chat/autocompleteHelper';
import backend from '@backend';
export default class StickersHelper extends AutocompleteHelper {
    constructor(appendTo, controller, chat, managers) {
        super({
            appendTo,
            controller,
            listType: 'xy',
            onSelect: async(target) => {
                return !(await this.chat.input.emoticonsDropdown.onMediaClick({ target }, true));
            },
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
        backend.stickers.getStickersByEmoticon({
            emoticon,
            includeOurStickers: true,
            includeServerStickers: this.chat.appSettings.stickers.suggest === 'all'
        }).then((stickers) => {
            if(!middleware()) {
                return;
            }
            if(this.init) {
                this.init();
                this.init = null;
            }
            if(!stickers.length) {
                this.toggle(true);
                return;
            }
            const container = this.list.cloneNode();
            const lazyLoadQueue = new LazyLoadQueue();
            const superStickerRenderer = new SuperStickerRenderer({
                regularLazyLoadQueue: lazyLoadQueue,
                group: this.chat.animationGroup,
                managers: this.managers
            });
            const ready = new Promise((resolve) => {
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
            ready.then(() => {
                if(!middleware()) {
                    return;
                }
                this.list.replaceWith(container);
                this.list = container;
                this.commitMiddleware();
                if(!this.onChangeScreen) {
                    this.onChangeScreen = () => {
                        const width = (this.list.childElementCount * mediaSizes.active.esgSticker.width) + (this.list.childElementCount - 1 * 1);
                        this.list.style.width = width + 'px';
                    };
                    mediaSizes.addEventListener('changeScreen', this.onChangeScreen);
                    this.listenerSetter = new ListenerSetter();
                    attachStickerViewerListeners({listenTo: this.container, listenerSetter: this.listenerSetter});
                }
                this.onChangeScreen();
                this.toggle(false);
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
