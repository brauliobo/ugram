import { MOUNT_CLASS_TO } from '@config/debug';
import EventListenerBase from '@helpers/eventListenerBase';
import { makeMediaSize } from '@helpers/mediaSize';
import { createStore } from 'solid-js/store';
import { getAppWindow, onAppWindowChange } from '@helpers/appWindow';
import {DEFAULT_MESSAGE_TEXT_SIZE, getMessageTargets} from '@/ugram/ux/messageGeometry';
export var ScreenSize;
(function (ScreenSize) {
    ScreenSize[ScreenSize["mobile"] = 0] = "mobile";
    ScreenSize[ScreenSize["medium"] = 1] = "medium";
    ScreenSize[ScreenSize["large"] = 2] = "large";
})(ScreenSize || (ScreenSize = {}));
const MOBILE_SIZE = 600;
// The medium↔large boundary IS the floating↔docked line: at/below this width the
// left sidebar floats as a drawer (ScreenSize.medium); above it it docks
// side-by-side and the chat sits beside it (ScreenSize.large), clamped to the
// leftover width (updateColumnWidths.ts). No separate narrow-docked tier.
const FLOATING_LEFT_SIDEBAR_SIZE = 925;
const LARGE_SIZE = 1680;
const CUSTOM_EMOJI_SIZE = makeMediaSize(20, 20);
const ESG_CUSTOM_EMOJI_SIZE = makeMediaSize(36, 36);
const EMOJI_STATUS_SIZE = makeMediaSize(18, 18);
const STORY_ASPECT_RATIO = 9 / 16;
const DEFAULT_DESKTOP_MESSAGE_TARGETS = getMessageTargets('desktop');
export const MEDIA_SIZE_LIMITS = Object.freeze({
    messageMaxWidth: DEFAULT_DESKTOP_MESSAGE_TARGETS.bubbleMax,
    messageMinWidth: DEFAULT_DESKTOP_MESSAGE_TARGETS.bubbleMin,
    mediaMaxWidth: DEFAULT_DESKTOP_MESSAGE_TARGETS.mediaMax,
    mediaMinSize: DEFAULT_DESKTOP_MESSAGE_TARGETS.mediaMin,
    gifMaxWidth: DEFAULT_DESKTOP_MESSAGE_TARGETS.gifMax,
    roundMaxSize: DEFAULT_DESKTOP_MESSAGE_TARGETS.roundMax,
    stickerMaxSize: DEFAULT_DESKTOP_MESSAGE_TARGETS.stickerMax,
    fileMinWidth: DEFAULT_DESKTOP_MESSAGE_TARGETS.fileMin
});
let messageTextSize = DEFAULT_MESSAGE_TEXT_SIZE;
export function getCurrentMessageTargets(isMobile = mediaSizes.isMobile) {
    return getMessageTargets(isMobile ? 'mobile' : 'desktop', messageTextSize);
}
export function getAudioWaveformWidth(duration, isMobile) {
    const limits = getMessageTargets(isMobile ? 'mobile' : 'desktop', messageTextSize);
    const minWidth = isMobile ? Math.min(152, limits.fileMin) : limits.fileMin;
    const maxWidth = isMobile ? Math.min(190, limits.mediaMax) : limits.mediaMax;
    return Math.max(minWidth, Math.min(duration / 60 * maxWidth, maxWidth));
}
export function makeStoryMediaSize(maxHeight) {
    return makeMediaSize(Math.round(maxHeight * STORY_ASPECT_RATIO), maxHeight);
}
const [store, setStore] = createStore({
    isMobile: false,
    isFloatingLeftSidebar: false,
    isLessThanFloatingLeftSidebar: false,
    active: undefined,
    activeScreen: undefined
});
class MediaSizes extends EventListenerBase {
    constructor() {
        super();
        this.screenSizes = [
            { key: ScreenSize.mobile, value: MOBILE_SIZE },
            { key: ScreenSize.medium, value: FLOATING_LEFT_SIDEBAR_SIZE },
            { key: ScreenSize.large, value: LARGE_SIZE }
        ];
        this.sizes = {
            handhelds: {
                regular: makeMediaSize(340, 340),
                story: makeStoryMediaSize(340),
                webpage: makeMediaSize(340, 200),
                album: makeMediaSize(340, 0),
                gif: makeMediaSize(320, 320),
                esgSticker: makeMediaSize(68, 68),
                animatedSticker: makeMediaSize(180, 180),
                staticSticker: makeMediaSize(180, 180),
                emojiSticker: makeMediaSize(112, 112),
                poll: makeMediaSize(240, 0),
                round: makeMediaSize(240, 240),
                documentName: makeMediaSize(200, 0),
                invoice: makeMediaSize(340, 340),
                extendedInvoice: makeMediaSize(340, 340),
                customEmoji: CUSTOM_EMOJI_SIZE,
                esgCustomEmoji: ESG_CUSTOM_EMOJI_SIZE,
                emojiStatus: EMOJI_STATUS_SIZE,
                popupSticker: makeMediaSize(68, 68)
            },
            desktop: {
                regular: makeMediaSize(MEDIA_SIZE_LIMITS.mediaMaxWidth, MEDIA_SIZE_LIMITS.mediaMaxWidth),
                story: makeStoryMediaSize(MEDIA_SIZE_LIMITS.mediaMaxWidth),
                webpage: makeMediaSize(MEDIA_SIZE_LIMITS.mediaMaxWidth, MEDIA_SIZE_LIMITS.mediaMaxWidth),
                album: makeMediaSize(MEDIA_SIZE_LIMITS.mediaMaxWidth, 0),
                gif: makeMediaSize(MEDIA_SIZE_LIMITS.gifMaxWidth, MEDIA_SIZE_LIMITS.gifMaxWidth),
                esgSticker: makeMediaSize(72, 72),
                animatedSticker: makeMediaSize(MEDIA_SIZE_LIMITS.stickerMaxSize, MEDIA_SIZE_LIMITS.stickerMaxSize),
                staticSticker: makeMediaSize(MEDIA_SIZE_LIMITS.stickerMaxSize, MEDIA_SIZE_LIMITS.stickerMaxSize),
                emojiSticker: makeMediaSize(112, 112),
                poll: makeMediaSize(330, 0),
                round: makeMediaSize(MEDIA_SIZE_LIMITS.roundMaxSize, MEDIA_SIZE_LIMITS.roundMaxSize),
                documentName: makeMediaSize(MEDIA_SIZE_LIMITS.fileMinWidth, 0),
                invoice: makeMediaSize(320, 320),
                extendedInvoice: makeMediaSize(420, 400),
                customEmoji: CUSTOM_EMOJI_SIZE,
                esgCustomEmoji: ESG_CUSTOM_EMOJI_SIZE,
                emojiStatus: EMOJI_STATUS_SIZE,
                popupSticker: makeMediaSize(80, 80)
            }
        };
        this.isMobile = false;
        this.isFloatingLeftSidebar = false;
        this.isLessThanFloatingLeftSidebar = false;
        this.handleResize = () => {
            const innerWidth = this.win.innerWidth;
            // this.isMobile = innerWidth <= 720;
            let activeScreen = this.screenSizes[0].key;
            for (let i = this.screenSizes.length - 1; i >= 0; --i) {
                if (this.screenSizes[i].value < innerWidth) {
                    activeScreen = (this.screenSizes[i + 1] || this.screenSizes[i]).key;
                    break;
                }
            }
            const wasScreen = this.activeScreen;
            const isMobile = activeScreen === ScreenSize.mobile;
            const isLessThanFloatingLeftSidebar = innerWidth <= FLOATING_LEFT_SIDEBAR_SIZE;
            this.activeScreen = activeScreen;
            this.isMobile = isMobile;
            this.isLessThanFloatingLeftSidebar = isLessThanFloatingLeftSidebar;
            this.isFloatingLeftSidebar = activeScreen === ScreenSize.medium && isLessThanFloatingLeftSidebar;
            this.active = isMobile ? this.sizes.handhelds : this.sizes.desktop;
            setStore({
                isMobile: this.isMobile,
                isFloatingLeftSidebar: this.isFloatingLeftSidebar,
                isLessThanFloatingLeftSidebar: this.isLessThanFloatingLeftSidebar,
                active: this.active,
                activeScreen: this.activeScreen
            });
            // console.time('esg');
            // const computedStyle = window.getComputedStyle(document.documentElement);
            // this.active.esgSticker.width = parseFloat(computedStyle.getPropertyValue('--esg-sticker-size'));
            // console.timeEnd('esg');
            if (wasScreen !== activeScreen) {
                // console.log('changeScreen', this.activeScreen, activeScreen);
                if (wasScreen !== undefined) {
                    this.dispatchEvent('changeScreen', wasScreen, activeScreen);
                }
            }
            if (wasScreen !== undefined) {
                this.dispatchEvent('resize');
            }
            /* if(this.isMobile) {
              for(let i in this.active) {
                // @ts-ignore
                let size = this.active[i];
                size.width = innerWidth
              }
            } */
        };
        this.onWinResize = () => {
            if (this.rAF)
                this.win.cancelAnimationFrame(this.rAF);
            this.rAF = this.win.requestAnimationFrame(() => {
                this.handleResize();
                this.rAF = 0;
            });
        };
        // Track the active app window (the tab, or the Document PiP window while popped out) so the
        // breakpoint math reads whichever viewport the app is actually rendered in.
        this.bindWindow(getAppWindow());
        onAppWindowChange((win) => this.bindWindow(win));
    }
    setMessageTextSize(value) {
        if(messageTextSize === value) return;
        messageTextSize = value;
        const handheld = getMessageTargets('mobile', value);
        const desktop = getMessageTargets('desktop', value);
        Object.assign(this.sizes.handhelds, {
            regular: makeMediaSize(handheld.mediaMax, handheld.mediaMax),
            story: makeStoryMediaSize(handheld.mediaMax),
            webpage: makeMediaSize(handheld.mediaMax, Math.round(200 * value / DEFAULT_MESSAGE_TEXT_SIZE)),
            album: makeMediaSize(handheld.mediaMax, 0),
            gif: makeMediaSize(handheld.gifMax, handheld.gifMax),
            animatedSticker: makeMediaSize(handheld.stickerMax, handheld.stickerMax),
            staticSticker: makeMediaSize(handheld.stickerMax, handheld.stickerMax),
            round: makeMediaSize(handheld.roundMax, handheld.roundMax),
            documentName: makeMediaSize(handheld.fileMin, 0)
        });
        Object.assign(this.sizes.desktop, {
            regular: makeMediaSize(desktop.mediaMax, desktop.mediaMax),
            story: makeStoryMediaSize(desktop.mediaMax),
            webpage: makeMediaSize(desktop.mediaMax, desktop.mediaMax),
            album: makeMediaSize(desktop.mediaMax, 0),
            gif: makeMediaSize(desktop.gifMax, desktop.gifMax),
            animatedSticker: makeMediaSize(desktop.stickerMax, desktop.stickerMax),
            staticSticker: makeMediaSize(desktop.stickerMax, desktop.stickerMax),
            round: makeMediaSize(desktop.roundMax, desktop.roundMax),
            documentName: makeMediaSize(desktop.fileMin, 0)
        });
        this.active = this.isMobile ? this.sizes.handhelds : this.sizes.desktop;
        setStore({active: this.active});
        this.dispatchEvent('resize');
    }
    bindWindow(win) {
        var _a;
        (_a = this.win) === null || _a === void 0 ? void 0 : _a.removeEventListener('resize', this.onWinResize);
        this.win = win;
        this.win.addEventListener('resize', this.onWinResize);
        this.handleResize();
    }
}
const mediaSizes = new MediaSizes();
MOUNT_CLASS_TO.mediaSizes = mediaSizes;
export default mediaSizes;
export function useMediaSizes() {
    return store;
}
