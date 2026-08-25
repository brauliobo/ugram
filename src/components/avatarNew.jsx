var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {getMiddleware} from '@helpers/middleware';
import clearMediaElementSource from '@helpers/dom/clearMediaElementSource';
import deferredPromise from '@helpers/cancellablePromise';
import {createSignal, createEffect, createMemo, onCleanup, createRoot, Show, on, createComputed} from 'solid-js';
import rootScope from '@lib/rootScope';
import {NULL_PEER_ID, REPLIES_PEER_ID, HIDDEN_PEER_ID} from '@appManagers/constants';
import {getPeerAvatarColorByPeer} from '@appManagers/utils/peers/getPeerColorById';
import getPeerPhoto from '@appManagers/utils/peers/getPeerPhoto';
import wrapAbbreviation from '@lib/richTextProcessor/wrapAbbreviation';
import getPeerInitials from '@components/wrappers/getPeerInitials';
import liteMode from '@helpers/liteMode';
import renderImageFromUrl, {renderImageFromUrlPromise} from '@helpers/dom/renderImageFromUrl';
import getPreviewURLFromBytes from '@helpers/bytes/getPreviewURLFromBytes';
import classNames from '@helpers/string/classNames';
import {wrapTopicIcon} from '@components/wrappers/messageActionTextNewUnsafe';
import documentFragmentToNodes from '@helpers/dom/documentFragmentToNodes';
import DashedCircle from '@helpers/canvas/dashedCircle';
import findUpClassName from '@helpers/dom/findUpClassName';
import apiManagerProxy from '@lib/apiManagerProxy';
import callbackify from '@helpers/callbackify';
import Icon from '@components/icon';
import wrapPhoto from '@components/wrappers/photo';
import customProperties from '@helpers/dom/customProperties';
import useIsNightTheme from '@hooks/useIsNightTheme';
import currencyStarIcon from '@components/currencyStarIcon';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import {appSettings} from '@helpers/solid/appSettings';
import {createAutoDeleteIcon} from '@components/autoDeleteIcon';
import {resolveElements} from '@solid-primitives/refs';
import toArray from '@helpers/array/toArray';
import computeLockColor from '@helpers/computeLockColor';
import createLoopingMutedVideo from '@helpers/dom/createLoopingMutedVideo';
import animationIntersector from '@components/animationIntersector';
const FADE_IN_DURATION = 200;
const TEST_SWAPPING = 0;
const avatarsMap = new Map();
const believeMe = new Map();
const seen = new Set();
function getAvatarQueueKey(peerId, threadId) {
    return peerId + (threadId ? '_' + threadId : '');
}
const onAvatarUpdate = ({peerId, threadId}) => {
    const key = getAvatarQueueKey(peerId, threadId);
    const set = avatarsMap.get(key);
    if(!(set === null || set === void 0 ? void 0 : set.size)) {
        return;
    }
    for(const avatar of set) {
        avatar.render();
    }
};
const onAvatarStoriesUpdate = ({peerId}) => {
    const key = getAvatarQueueKey(peerId);
    const set = avatarsMap.get(key);
    if(!(set === null || set === void 0 ? void 0 : set.size)) {
        return;
    }
    for(const avatar of set) {
        avatar.updateStoriesSegments();
    }
};
rootScope.addEventListener('avatar_update', onAvatarUpdate);
rootScope.addEventListener('peer_title_edit', (data) => __awaiter(void 0, void 0, void 0, function* () {
    if(!data.threadId && (yield rootScope.managers.appAvatarsManager.isAvatarCached(data.peerId)))
        return;
    onAvatarUpdate(data);
}));
rootScope.addEventListener('peer_stories', ({peerId}) => {
    onAvatarStoriesUpdate({peerId});
});
rootScope.addEventListener('stories_read', onAvatarStoriesUpdate);
rootScope.addEventListener('story_deleted', onAvatarStoriesUpdate);
rootScope.addEventListener('story_new', onAvatarStoriesUpdate);
function createAvatarVideo(url, startTime, middleware) {
    const video = createLoopingMutedVideo(url, 'avatar-photo avatar-video', startTime, middleware);
    // Pause videos that are off-screen, blurred, idle or disabled by lite mode.
    // Observing the video itself also lets the intersector notice DOM removal.
    animationIntersector.addAnimation({
        animation: video,
        observeElement: video,
        type: 'video'
    });
    middleware.onClean(() => {
        animationIntersector.removeAnimationByPlayer(video);
        clearMediaElementSource(video);
        video.remove();
    });
    return video;
}
const getStoriesSegments = (peerId, storyId) => __awaiter(void 0, void 0, void 0, function* () {
    if(storyId) {
        const storyUnreadType = yield rootScope.managers.appStoriesManager.getUnreadType(peerId, storyId);
        const segments = [{
                length: 1,
                type: storyUnreadType
            }];
        return {
            cached: true,
            result: Promise.resolve(segments)
        };
    }
    return rootScope.managers.acknowledged.appStoriesManager.getPeerStoriesSegments(peerId);
});
const createUnreadGradient = (context, size, dpr) => {
    const gradient = context.createLinearGradient(size * 0.9156 * dpr, size * -0.05695821429 * dpr, size * 0.1342364286 * dpr, size * 1.02370714286 * dpr);
    gradient.addColorStop(0, customProperties.getProperty('avatar-color-story-unread-from'));
    gradient.addColorStop(1, customProperties.getProperty('avatar-color-story-unread-to'));
    return gradient;
};
const createCloseGradient = (context, size, dpr) => {
    const gradient = context.createLinearGradient(size * 0.5 * dpr, size * 0 * dpr, size * 0.5 * dpr, size * 1 * dpr);
    gradient.addColorStop(0, customProperties.getProperty('avatar-color-story-close-from'));
    gradient.addColorStop(1, customProperties.getProperty('avatar-color-story-close-to'));
    return gradient;
};
export function findUpAvatar(target) {
    let avatar = findUpClassName(target, 'avatar');
    if(avatar)
        avatar = findUpClassName(avatar, 'has-stories') || avatar;
    return avatar;
}
function loadAvatarVideoOverlay(peerId_1, photo_1, middleware_1) {
    return __awaiter(this, arguments, void 0, function* (peerId, photo, middleware, videoSize = 'photo_video') {
        // Load the URL and the video_start_ts (cover/start frame) in parallel so
        // playback can begin at that frame, matching the static cover.
        const [url, videoStartTs] = yield Promise.all([
            Promise.resolve(apiManagerProxy.loadAvatar(peerId, photo, videoSize)).catch(() => undefined),
            rootScope.managers.appAvatarsManager.getAvatarVideoStartTs(peerId, photo, videoSize === 'photo_video_full').catch(() => undefined)
        ]);
        if(!url || !middleware()) {
            return;
        }
        // Muted-autoplay setup with src assigned last (see helper) — retry on
        // canplay/loadeddata covers the "interrupted by a new load request" reject.
        return createAvatarVideo(url, videoStartTs, middleware);
    });
}
const calculateSegmentsDimensions = (s) => {
    const willBeSize = Math.round(s * (1 - 6 / 54));
    const totalSvgSize = s * (1 + 2 / 54);
    const multiplier = s / 54;
    const strokeWidth = 2 * multiplier;
    return {
        size: s,
        willBeSize,
        totalSvgSize,
        multiplier,
        strokeWidth
    };
};
export function wrapPhotoToAvatar(avatarElem, photo, boxSize = 100, photoSize) {
    // The profile re-mounts its avatar several times while peer data loads. If the
    // full photo is already cached, skip the appearance fade so the re-mounts are
    // seamless instead of replaying the fade-in (avatar "blinking" away and back).
    // The first, uncached load still fades in normally.
    const middleware = avatarElem.getMiddleware();
    const cacheContext = apiManagerProxy.getCacheContext(photo, photoSize === null || photoSize === void 0 ? void 0 : photoSize.type);
    return wrapPhoto({
        container: avatarElem.node,
        message: null,
        photo,
        boxHeight: boxSize,
        boxWidth: boxSize,
        withoutPreloader: true,
        size: photoSize,
        noFadeIn: !!(cacheContext === null || cacheContext === void 0 ? void 0 : cacheContext.downloaded),
        middleware
    }).then((result) => {
        var _a;
        avatarElem.node.classList.replace('media-container', 'avatar-relative');
        avatarElem.node.style.width = avatarElem.node.style.height = '';
        [result.images.thumb, result.images.full].forEach((image) => {
            if(!image) {
                return;
            }
            image.classList.replace('media-photo', 'avatar-photo');
            image.classList.add('identity-circle__fill');
        });
        if(result.images.thumb) {
            result.images.thumb.classList.add('avatar-photo-thumbnail');
        }
        // For photos that include a video variant (animated profile photo), overlay
        // a muted looping <video> on top of the still image once it is loaded.
        if((_a = photo === null || photo === void 0 ? void 0 : photo.video_sizes) === null || _a === void 0 ? void 0 : _a.length) {
            attachAvatarVideoFromPhoto(avatarElem.node, photo, middleware);
        }
        return result.loadPromises.thumb;
    });
}
function attachAvatarVideoFromPhoto(container, photo, middleware) {
    return __awaiter(this, void 0, void 0, function* () {
        const [{default: chooseProfileVideoSize}, {default: appDownloadManager}] = yield Promise.all([
            import('@appManagers/utils/photos/chooseProfileVideoSize'),
            import('@lib/appDownloadManager')
        ]);
        const videoSize = chooseProfileVideoSize(photo, 'full');
        if(!videoSize)
            return;
        const url = yield appDownloadManager.downloadMediaURL({
            media: photo,
            thumb: videoSize
        });
        if(!middleware())
            return;
        container.appendChild(createAvatarVideo(url, videoSize.video_start_ts, middleware));
    });
}
export function StoriesSegments(props) {
    const [storiesSegments, setStoriesSegments] = createSignal();
    const storyDimensions = createMemo((previousDimensions) => {
        if(storiesSegments() === undefined) {
            return;
        }
        if((previousDimensions === null || previousDimensions === void 0 ? void 0 : previousDimensions.size) === props.size) {
            return previousDimensions;
        }
        return calculateSegmentsDimensions(props.size);
    });
    const storiesCircle = createMemo(() => {
        // if(isStoryFolded()) {
        //   return;
        // }
        const dimensions = storyDimensions();
        if(!dimensions) {
            return;
        }
        let simple;
        if(props.isStoryFolded !== undefined || props.simple) {
            const status = createMemo(() => {
                const segments = storiesSegments();
                const firstCloseSegment = segments.find((segment) => segment.type === 'close');
                const segment = firstCloseSegment || segments.find((segment) => segment.type === 'unread') || segments[0];
                return segment.type;
            });
            simple = (<div class="avatar-stories-simple" classList={{['is-' + status()]: true}}>

        </div>);
            if(props.simple)
                return simple;
        }
        const segmentToSection = (segment, unreadAsClose) => {
            var _a;
            if(segment.type === 'read') {
                return {
                    color: ((_a = props.colors) === null || _a === void 0 ? void 0 : _a.read) || customProperties.getProperty('avatar-color-story-read'),
                    length: segment.length,
                    lineWidth: dimensions.strokeWidth / 2
                };
            }
            if(segment.type === 'close' || unreadAsClose) {
                return {
                    color: closeGradient !== null && closeGradient !== void 0 ? closeGradient : (closeGradient = createCloseGradient(context, canvas.width, dpr)),
                    length: segment.length,
                    lineWidth: dimensions.strokeWidth
                };
            }
            else {
                return {
                    color: unreadGradient !== null && unreadGradient !== void 0 ? unreadGradient : (unreadGradient = createUnreadGradient(context, canvas.width, dpr)),
                    length: segment.length,
                    lineWidth: dimensions.strokeWidth
                };
            }
        };
        const dashedCircle = new DashedCircle();
        const {canvas, context, dpr} = dashedCircle;
        dashedCircle.prepare({
            radius: dimensions.size / 2,
            gap: 4 * dimensions.multiplier,
            width: dimensions.totalSvgSize,
            height: dimensions.totalSvgSize
        });
        let unreadGradient, closeGradient;
        canvas.style.setProperty('--offset', `${(dimensions.totalSvgSize - dimensions.size) / -2}px`);
        canvas.classList.add('avatar-stories-svg');
        const render = () => {
            const segments = storiesSegments();
            const firstCloseSegment = segments.find((segment) => segment.type === 'close');
            let sections = segments.map((segment) => segmentToSection(segment, !!firstCloseSegment));
            const totalLength = sections.reduce((sum, section) => sum + section.length, 0);
            if(totalLength > 30) {
                sections = sections.map((section) => (Object.assign(Object.assign({}, section), {length: Math.floor(section.length / totalLength * 30)}))).filter((section) => section.length > 0);
            }
            dashedCircle.render(sections);
        };
        const isNightTheme = useIsNightTheme();
        createEffect(on([isNightTheme, storiesSegments], () => {
            unreadGradient = closeGradient = undefined;
            render();
        }));
        return simple ? (<>
        {canvas}
        {simple}
      </>) : canvas;
    });
    return {setStoriesSegments, storyDimensions, storiesCircle};
}
export const AvatarNew = (props) => {
    var _a, _b;
    const [ready, setReady] = createSignal(false);
    const [icon, setIcon] = createSignal();
    const [media, setMedia] = createSignal();
    const [video, setVideo] = createSignal();
    const [thumb, setThumb] = createSignal();
    const [abbreviature, setAbbreviature] = createSignal();
    const [color, setColor] = createSignal();
    const [isForum, setIsForum] = createSignal(false);
    const [isTopic, setIsTopic] = createSignal(false);
    const [isMonoforum, setIsMonoforum] = createSignal(false);
    const [isSubscribed, setIsSubscribed] = createSignal(false);
    const {setStoriesSegments, storyDimensions, storiesCircle} = StoriesSegments({
        size: props.size,
        colors: props.storyColors,
        isStoryFolded: props.isStoryFolded
    });
    const [autoDeletePeriod, setAutoDeletePeriod] = createSignal();
    createComputed(() => { var _a; return setAutoDeletePeriod((_a = props.autoDeletePeriod) !== null && _a !== void 0 ? _a : 0); });
    const autoDeletePeriodBackground = createMemo(() => {
        if(!autoDeletePeriod())
            return;
        const mediaElement = toArray(resolveElements(media, (el) => el instanceof HTMLImageElement)())[0];
        if(!mediaElement)
            return;
        const smallSize = 20;
        const canvas = document.createElement('canvas');
        canvas.width = smallSize;
        canvas.height = smallSize;
        const imgW = mediaElement.naturalWidth;
        const imgH = mediaElement.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(mediaElement, imgW * 0.75, imgH * 0.75, imgW * 0.25, imgH * 0.25, 0, 0, smallSize, smallSize);
        return computeLockColor(canvas);
    });
    const readyPromise = deferredPromise();
    const readyThumbPromise = deferredPromise();
    const myId = rootScope.myId;
    const managers = rootScope.managers;
    const middlewareHelper = ((_a = props.wrapOptions) === null || _a === void 0 ? void 0 : _a.middleware) ? props.wrapOptions.middleware.create() : getMiddleware();
    let addedToQueue = false, lastRenderPromise;
    onCleanup(() => {
        var _a;
        lastRenderPromise = undefined;
        middlewareHelper.destroy();
        readyPromise.resolve();
        cleanLastKey();
        (_a = props.lazyLoadQueue) === null || _a === void 0 ? void 0 : _a.delete({div: node});
    });
    // const owner = getOwner();
    const _setMedia = (media) => {
        setMedia(media);
        setReady(true);
        readyPromise.resolve();
        readyThumbPromise.resolve();
    };
    const _setThumb = (thumb) => {
        setThumb(thumb);
        setReady(true);
        readyThumbPromise.resolve();
    };
    const getKey = () => getAvatarQueueKey(props.peerId, props.threadId);
    const cleanLastKey = () => {
        if(!lastKey) {
            return;
        }
        const set = believeMe.get(lastKey);
        if(set) {
            set.delete(this);
            if(!set.size) {
                believeMe.delete(lastKey);
            }
        }
        const avatarsSet = avatarsMap.get(lastKey);
        if(!(avatarsSet === null || avatarsSet === void 0 ? void 0 : avatarsSet.delete(ret))) {
            return;
        }
        if(!avatarsSet.size) {
            avatarsMap.delete(lastKey);
        }
    };
    const putAvatar = (options) => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b, _c;
        const middleware = middlewareHelper.get();
        const {peerId, useCache} = props;
        const {photo, size} = options;
        // Drop any previously rendered video overlay — the new avatar load will
        // re-issue the lazy video fetch if this photo also has a video variant.
        // Must clear for the FINAL size of this avatar (photo_big for big avatars,
        // photo_small for dialog/topbar), otherwise a recycled small avatar keeps
        // playing the previous peer's video.
        const finalSizeForClear = props.isBig ? 'photo_big' : 'photo_small';
        if(size === finalSizeForClear)
            setVideo();
        const result = apiManagerProxy.loadAvatar(peerId, photo, size, props.accountNumber);
        const loadPromise = result;
        const cached = !(result instanceof Promise);
        const animate = !cached && liteMode.isAvailable('animations') && !props.noFadeIn;
        const image = document.createElement('img');
        const element = image;
        element.className = classNames('avatar-photo', 'identity-circle__fill', animate && 'fade-in');
        let renderThumbPromise;
        let callback;
        let thumbImage, thumbElement;
        if(cached) {
            callback = () => {
                if(!middleware()) {
                    return;
                }
                _setMedia(element);
            };
        }
        else {
            if(size === 'photo_big') { // let's load small photo first
                const res = yield putAvatar({photo, size: 'photo_small'});
                if(!middleware()) {
                    return;
                }
                renderThumbPromise = res.loadThumbPromise || res.loadPromise;
                thumbImage = res.thumbImage;
            }
            else if(photo.stripped_thumb) {
                thumbElement = thumbImage = document.createElement('img');
                thumbImage.className = 'avatar-photo avatar-photo-thumbnail identity-circle__fill';
                const url = getPreviewURLFromBytes(photo.stripped_thumb);
                renderThumbPromise = renderImageFromUrlPromise(thumbImage, url, props.useCache, props.processImageOnLoad).then((rendered) => {
                    if(!rendered || media() || !middleware()) {
                        return;
                    }
                    _setThumb(thumbElement);
                });
            }
            callback = () => {
                if(!middleware()) {
                    return;
                }
                _setMedia(element);
                if(animate) {
                    setTimeout(() => {
                        image.classList.remove('fade-in');
                        setThumb();
                    }, animate ? FADE_IN_DURATION : 0);
                }
                else {
                    setThumb();
                }
            };
        }
        // Resolves to whether the image actually rendered: the download can fail
        // (e.g. FILE_ID_INVALID when the cached peer references a stale photo_id).
        // On failure keep the colour/initials placeholder and settle the ready
        // promises — chat opening (bubbleGroups.createAvatar), the media viewer and
        // profile avatars all await readyThumbPromise, so leaving it pending blocks
        // them — and swallow the rejection so it doesn't surface as unhandled.
        const settleFailedRender = () => {
            if(middleware()) {
                setReady(true);
                readyPromise.resolve();
                readyThumbPromise.resolve();
            }
            return false;
        };
        const renderPromise = callbackify(loadPromise, (url) => {
            const result = renderImageFromUrl(image, url, undefined, useCache, props.processImageOnLoad);
            return callbackify(result, (rendered) => {
                if(rendered) {
                    callback();
                }
                return rendered;
            });
        }).then((rendered) => {
            if(rendered) {
                return true;
            }
            return settleFailedRender();
        }, settleFailedRender);
        // After the static image loads, if the photo has a video variant, lazily
        // load and overlay the looping muted video. Played in the profile (isBig)
        // and in opted-in surfaces (chat list / topbar via withVideoAvatar), but
        // NOT in message bubbles. Gated by lite-mode video so power-saving disables
        // it everywhere. The final loaded size is photo_big for big avatars and
        // photo_small otherwise — guard on it so we trigger exactly once.
        //
        // In the small surfaces (chat list / topbar) a video avatar animates ONLY for a
        // Premium USER — matching Telegram Android exactly. ImageReceiver.setForUserOrChat
        // sets a videoLocation only when isPremiumUser(user) && has_video; its chat branch
        // sets no video at all. So in the list/topbar non-Premium users, bots (bots can't
        // hold Premium) and groups/channels are all STATIC — only Premium users animate.
        // The big profile (isBig) and the avatar viewer are separate, ungated paths and
        // animate for everyone. Owner Premium is read synchronously from the cached peers
        // mirror, so this adds no request to the avatar-render path.
        const finalSize = props.isBig ? 'photo_big' : 'photo_small';
        const photoHasVideo = (photo._ === 'userProfilePhoto' || photo._ === 'chatPhoto') && ((_a = photo.pFlags) === null || _a === void 0 ? void 0 : _a.has_video);
        const ownerIsPremiumUser = photo._ === 'userProfilePhoto' && !!peerId &&
            !!((_c = (_b = apiManagerProxy.getUser(peerId.toUserId())) === null || _b === void 0 ? void 0 : _b.pFlags) === null || _c === void 0 ? void 0 : _c.premium);
        const wantsVideo = (props.isBig || (props.withVideoAvatar && ownerIsPremiumUser)) &&
            liteMode.isAvailable('video');
        if(wantsVideo && photoHasVideo && size === finalSize) {
            renderPromise.then((rendered) => {
                if(!rendered || !middleware())
                    return;
                // Big profile avatar gets the full-quality video ('u'); chat list /
                // topbar use the small preview ('p') to save bandwidth.
                const videoSize = props.isBig ? 'photo_video_full' : 'photo_video';
                loadAvatarVideoOverlay(peerId, photo, middleware, videoSize).then((videoElement) => {
                    if(!middleware() || !videoElement)
                        return;
                    setVideo(videoElement);
                });
            });
        }
        return {
            cached,
            loadPromise: renderPromise,
            loadThumbPromise: cached ? renderPromise : renderThumbPromise || Promise.resolve(),
            thumbImage,
            thumbElement,
            image,
            element
        };
    });
    const set = ({abbreviature, icon, color, isForum, isTopic, isSubscribed, isMonoforum, storiesSegments}) => {
        setThumb();
        setMedia();
        setVideo();
        setIcon(icon);
        setAbbreviature(abbreviature);
        setColor(color);
        setIsForum(isForum);
        setIsTopic(isTopic);
        setIsSubscribed(isSubscribed);
        setIsMonoforum(isMonoforum);
        setStoriesSegments(storiesSegments);
    };
    const updateStoriesSegments = () => __awaiter(void 0, void 0, void 0, function* () {
        if(!props.withStories || (props.peerId === rootScope.myId && props.isDialog)) {
            return;
        }
        const segments = yield (yield getStoriesSegments(props.peerId, props.storyId)).result;
        if(lastRenderPromise) {
            const result = yield lastRenderPromise;
            yield (result === null || result === void 0 ? void 0 : result.loadThumbPromise);
        }
        setStoriesSegments(segments);
    });
    const _render = (onlyThumb) => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b, _c, _d, _e, _f, _g;
        const middleware = middlewareHelper.get();
        const {isDialog, withStories, storyId, isBig, peerTitle: title, wrapOptions} = props;
        let {peerId, threadId} = props;
        if(title !== undefined) {
            peerId = NULL_PEER_ID;
        }
        if(props.asAllChats) {
            set({
                icon: 'round_chats_filled'
            });
            return;
        }
        if(peerId === myId && isDialog) {
            set({
                icon: props.meAsNotes ? 'mynotes' : 'saved',
                isForum: !props.meAsNotes && appSettings.savedAsForum
            });
            !props.meAsNotes && createRoot((dispose) => {
                createEffect(on(() => appSettings.savedAsForum, setIsForum, {defer: true}));
                middleware.onDestroy(dispose);
            });
            return;
        }
        // * fix monoforum
        if(threadId && apiManagerProxy.isMonoforum(peerId)) {
            peerId = threadId;
            threadId = undefined;
        }
        const peer = (_a = props.peer) !== null && _a !== void 0 ? _a : apiManagerProxy.getPeer(peerId);
        if(title) {
            const color = getPeerAvatarColorByPeer(peer);
            const abbr = wrapAbbreviation(title);
            set({
                abbreviature: documentFragmentToNodes(abbr),
                color
            });
            return;
        }
        if(threadId) {
            const topic = yield managers.dialogsStorage.getForumTopic(peerId, threadId);
            set({isTopic: true});
            return wrapTopicIcon(Object.assign(Object.assign({}, wrapOptions), {middleware,
                topic, lazyLoadQueue: false})).then((icon) => {
                _setMedia(icon);
                return undefined;
            });
        }
        if(!middleware()) {
            return;
        }
        if(peerId !== NULL_PEER_ID && peerId.isUser() && ((_b = peer === null || peer === void 0 ? void 0 : peer.pFlags) === null || _b === void 0 ? void 0 : _b.deleted)) {
            set({color: 'archive', icon: 'deletedaccount'});
            return;
        }
        const _isForum = !!((_c = peer === null || peer === void 0 ? void 0 : peer.pFlags) === null || _c === void 0 ? void 0 : _c.forum);
        const _isSubscribed = (_d = props.isSubscribed) !== null && _d !== void 0 ? _d : !!(peer === null || peer === void 0 ? void 0 : peer.subscription_until_date);
        const storiesSegmentsResult = withStories && ((peer === null || peer === void 0 ? void 0 : peer.stories_max_id) || storyId) && (yield getStoriesSegments(peerId, storyId));
        const storiesSegments = (storiesSegmentsResult === null || storiesSegmentsResult === void 0 ? void 0 : storiesSegmentsResult.cached) ? yield storiesSegmentsResult.result : undefined;
        if(!middleware()) {
            return;
        }
        const size = isBig ? 'photo_big' : 'photo_small';
        const linkedMonoforumPeer = (peer === null || peer === void 0 ? void 0 : peer._) === 'channel' && ((_e = peer.pFlags) === null || _e === void 0 ? void 0 : _e.monoforum) && peer.linked_monoforum_id ? yield managers.appChatsManager.getChat((_g = (_f = peer.linked_monoforum_id).toPeerId) === null || _g === void 0 ? void 0 : _g.call(_f)) : undefined;
        const photo = getPeerPhoto(linkedMonoforumPeer || peer);
        const avatarAvailable = !!photo;
        const avatarRendered = avatarAvailable && !!media(); // if avatar isn't available, let's reset it
        const sameAccount = props.accountNumber === getCurrentAccount();
        let isAvatarCached = sameAccount && avatarAvailable && apiManagerProxy.isAvatarCached(peerId, size);
        // A big avatar's photo_big often isn't cached on first open, but the small
        // thumb usually is (loaded by the chat list). Treat it as cached so we render
        // that thumb instantly instead of flashing the colour placeholder while
        // photo_big downloads (the visible "blink" when opening/switching profiles).
        if(!isAvatarCached && isBig && avatarAvailable && sameAccount) {
            isAvatarCached = apiManagerProxy.isAvatarCached(peerId, 'photo_small');
        }
        if(!middleware()) {
            return;
        }
        let isSet = false;
        if(!avatarRendered && !isAvatarCached) {
            let color;
            if(peerId && (peerId !== myId || !isDialog)) {
                color = getPeerAvatarColorByPeer(peer);
            }
            if(peerId === REPLIES_PEER_ID) {
                set({color, icon: 'reply_filled'});
                return;
            }
            if(peerId === HIDDEN_PEER_ID) {
                set({color: 'violet', icon: 'author_hidden'});
                return;
            }
            const abbr = /* title ? wrapAbbreviation(title) :  */ getPeerInitials(peer);
            set({
                abbreviature: documentFragmentToNodes(abbr),
                color,
                isForum: _isForum,
                isSubscribed: _isSubscribed,
                isMonoforum: !!linkedMonoforumPeer,
                storiesSegments
            });
            isSet = true;
            // return Promise.resolve(true);
        }
        if(storiesSegmentsResult && !storiesSegmentsResult.cached) {
            updateStoriesSegments();
        }
        if(avatarAvailable /*  && false */) {
            const promise = putAvatar({photo, size, onlyThumb});
            if(isSet) {
                return promise;
            }
            const changeSegments = !!storiesSegments;
            const changeForum = _isForum !== isForum();
            const changeIsSubcribed = _isSubscribed !== isSubscribed();
            promise.then(({loadThumbPromise}) => loadThumbPromise).then(() => {
                if(!middleware()) {
                    return;
                }
                if(changeSegments) {
                    setStoriesSegments(storiesSegments);
                }
                if(changeForum) {
                    setIsForum(_isForum);
                }
                if(changeIsSubcribed) {
                    setIsSubscribed(_isSubscribed);
                }
                if(TEST_SWAPPING && peerId === TEST_SWAPPING) {
                    let i = true;
                    setInterval(() => {
                        i = !i;
                        setStoriesSegments(i ? undefined : storiesSegments);
                        console.log(media());
                    }, 3e3);
                }
            });
            // recordPromise(promise, 'putAvatar-' + peerId);
            return promise;
        }
    });
    const processResult = (result) => {
        if(!result && !isTopic()) {
            _setMedia();
        }
        lastRenderPromise = undefined;
        return result;
    };
    let lastKey;
    const render = (_props) => __awaiter(void 0, void 0, void 0, function* () {
        const key = getKey();
        if(key !== lastKey) {
            cleanLastKey();
            lastKey = key;
            let set = avatarsMap.get(key);
            if(!set) {
                avatarsMap.set(key, set = new Set());
            }
            set.add(ret);
        }
        if((_props === null || _props === void 0 ? void 0 : _props.peerId) !== undefined && props.peerId !== _props.peerId) {
            node.dataset.peerId = '' + _props.peerId;
        }
        if(_props)
            Object.assign(props, _props);
        middlewareHelper.clean();
        const middleware = middlewareHelper.get();
        if(props.lazyLoadQueue) {
            if(!seen.has(props.peerId)) {
                if(addedToQueue)
                    return;
                addedToQueue = true;
                const key = getKey();
                let set = believeMe.get(key);
                if(!set) {
                    believeMe.set(key, set = new Set());
                }
                set.add(ret);
                props.lazyLoadQueue.push({
                    div: node,
                    load: () => {
                        seen.add(props.peerId);
                        return render();
                    }
                });
                const promise = lastRenderPromise = _render(true);
                const result = yield promise;
                if(!middleware()) {
                    return;
                }
                return processResult(result);
            }
            else if(addedToQueue) {
                props.lazyLoadQueue.delete({div: node});
            }
        }
        seen.add(props.peerId);
        const promise = lastRenderPromise = _render();
        const set = believeMe.get(key);
        if(set) {
            set.delete(ret);
            const arr = Array.from(set);
            believeMe.delete(key);
            for(let i = 0, length = arr.length; i < length; ++i) {
                arr[i].render();
            }
        }
        const result = yield promise;
        if(!middleware()) {
            return;
        }
        if(addedToQueue) {
            addedToQueue = false;
        }
        return processResult(result);
    });
    if(props.onStoriesStatus) {
        createEffect(() => {
            props.onStoriesStatus(!!storyDimensions());
        });
    }
    const innerClassList = () => {
        return {
            'is-forum': isForum(),
            'is-topic': isTopic(),
            'is-monoforum': isMonoforum(),
            'is-relative': !!autoDeletePeriod(),
            'has-avatar-media': !!thumb() || !!media() || !!video(),
            // The video overlay is absolutely positioned (inset: 0); without a
            // positioning context it would anchor to the wrong ancestor.
            'avatar-relative': !!thumb() || !!abbreviature() || isSubscribed() || !!video()
        };
    };
    const classList = () => {
        return Object.assign(Object.assign({}, (!storiesCircle() && innerClassList())), {'has-stories': !!storyDimensions()});
    };
    const style = () => {
        var _a, _b;
        const dimensions = storyDimensions();
        return {
            'padding': dimensions ? (dimensions.size - dimensions.willBeSize) / 2 + 'px' : undefined,
            '--size': isTopic() && ((_b = (_a = props.wrapOptions) === null || _a === void 0 ? void 0 : _a.customEmojiSize) === null || _b === void 0 ? void 0 : _b.width) ? props.wrapOptions.customEmojiSize.width + 'px' : undefined
        };
    };
    const inner = (<>
      {icon() && Icon(icon(), 'avatar-icon', 'identity-circle__content', 'avatar-icon-' + icon())}
      {thumb()}
      {media()}
      {abbreviature() && !thumb() && !media() && <span class="avatar-abbreviation identity-circle__content">{abbreviature()}</span>}
      {video()}
      {isSubscribed() && currencyStarIcon({class: 'avatar-star', stroke: true})}
      {autoDeletePeriod() && (<div class="avatar-auto-delete-timer">
          <Show when={autoDeletePeriodBackground() || color()}>
            <div class="avatar-auto-delete-timer__background" classList={{
                'avatar-auto-delete-timer__background--color': !!color()
            }} style={{
                background: autoDeletePeriodBackground() ? `url(${autoDeletePeriodBackground()})` : undefined
            }}/>
          </Show>
          <div class="avatar-auto-delete-timer__icon">
            {createAutoDeleteIcon(autoDeletePeriod())}
          </div>
        </div>)}
    </>);
    // ! if I remove first inner div, then it will be broken
    const wtf = (<Show when={storyDimensions()} fallback={inner}>
      <div>
        {storiesCircle()}
        {props.isStoryFolded !== undefined && <div class="avatar-background"></div>}
        <div class={`avatar avatar-like avatar-${storyDimensions().willBeSize} avatar-gradient`} classList={innerClassList()} data-color={color()}>
          {inner}
        </div>
      </div>
    </Show>);
    let node;
    const element = (<div ref={node} class={`avatar avatar-like identity-circle avatar-${props.size} avatar-gradient ${(_b = props.class) !== null && _b !== void 0 ? _b : ''}`} classList={classList()} data-color={color()} data-peer-id={props.peerId} data-thread-id={props.threadId} data-story-id={props.storyId} style={style()} {...(props.props || {})}>
      {wtf}
    </div>);
    const ret = {
        element,
        ready,
        readyPromise,
        readyThumbPromise,
        node,
        render,
        setIcon,
        setStoriesSegments,
        setIsSubscribed,
        setAutoDeletePeriod,
        updateStoriesSegments,
        getMiddleware: () => middlewareHelper.get(),
        set,
        color
    };
    if(props.peerId !== undefined ||
        props.peerTitle !== undefined ||
        props.peer !== undefined) {
        render();
    }
    // let resolved = false;
    // readyThumbPromise.finally(() => {
    //   resolved = true;
    // });
    // setTimeout(() => {
    //   if(!resolved) {
    //     console.error('wtf');
    //     readyThumbPromise.resolve();
    //   }
    // }, 1e3);
    return ret;
};
export function AvatarNewTsx(props) {
    const el = AvatarNew(props);
    createEffect(on(() => props.peerId, () => {
        el.render();
    }));
    return el.element;
}
export function avatarNew(props) {
    return createRoot((dispose) => {
        var _a;
        props.middleware.onDestroy(dispose);
        ((_a = props.wrapOptions) !== null && _a !== void 0 ? _a : (props.wrapOptions = {})).middleware = props.middleware;
        return AvatarNew(props);
    });
}
