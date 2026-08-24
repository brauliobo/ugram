/* @refresh reload */
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { animateSingle, cancelAnimationByKey } from '@helpers/animation';
import { bindActiveWindowListener, getAppWindow, getOverlayRoot } from '@helpers/appWindow';
import cancelEvent from '@helpers/dom/cancelEvent';
import overlayCounter from '@helpers/overlayCounter';
import throttle from '@helpers/schedulers/throttle';
import classNames from '@helpers/string/classNames';
import windowSize from '@helpers/windowSize';
import animationIntersector from '@components/animationIntersector';
import appNavigationController from '@components/appNavigationController';
import PeerTitle from '@components/peerTitle';
import SwipeHandler from '@components/swipeHandler';
import styles from '@components/stories/viewer.module.scss';
import { createSignal, createEffect, For, onCleanup, createMemo, mergeProps, splitProps, untrack, on, getOwner, runWithOwner, createRoot, onMount, createReaction, Show, createRenderEffect } from 'solid-js';
import { unwrap } from 'solid-js/store';
import { Portal } from 'solid-js/web';
import rootScope from '@lib/rootScope';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import wrapMessageEntities from '@lib/richTextProcessor/wrapMessageEntities';
import tsNow from '@helpers/tsNow';
import { i18n, joinElementsWith } from '@lib/langPack';
import formatDuration, { DurationType } from '@helpers/formatDuration';
import { easeOutCubicApply } from '@helpers/easing/easeOutCubic';
import findUpClassName from '@helpers/dom/findUpClassName';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import { onMediaCaptionClick } from '@components/mediaViewer';
import ChatInput from '@components/chat/input';
import appImManager from '@lib/appImManager';
import Chat from '@components/chat/chat';
import { ChatType } from '@components/chat/chatType';
import middlewarePromise from '@helpers/middlewarePromise';
import emoticonsDropdown from '@components/emoticonsDropdown';
import showPickUserPopup from '@components/popups/pickUser';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import { copyTextToClipboard } from '@helpers/clipboard';
import { toastNew } from '@components/toast';
import debounce from '@helpers/schedulers/debounce';
import appDownloadManager from '@lib/appDownloadManager';
import getMediaFromMessage from '@appManagers/utils/messages/getMediaFromMessage';
import confirmationPopup from '@components/confirmationPopup';
import { formatDateAccordingToTodayNew, formatFullSentTime } from '@helpers/date';
import getVisibleRect from '@helpers/dom/getVisibleRect';
import onMediaLoad from '@helpers/onMediaLoad';
import { AvatarNew, avatarNew } from '@components/avatarNew';
import documentFragmentToNodes from '@helpers/dom/documentFragmentToNodes';
import { SERVICE_PEER_ID } from '@appManagers/constants';
import idleController from '@helpers/idleController';
import OverlayClickHandler from '@helpers/overlayClickHandler';
import getStoryPrivacyType from '@appManagers/utils/stories/privacyType';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import StackedAvatars from '@components/stackedAvatars';
import { processDialogElementForReaction } from '@components/popups/reactedList';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import focusInput from '@helpers/dom/focusInput';
import { wrapStoryMedia } from '@components/stories/preview';
import { useStories, StoriesProvider } from '@components/stories/store';
import createUnifiedSignal from '@helpers/solid/createUnifiedSignal';
import setBlankToAnchor from '@lib/richTextProcessor/setBlankToAnchor';
import liteMode from '@helpers/liteMode';
import Icon from '@components/icon';
import { ChatReactionsMenu } from '@components/chat/reactionsMenu';
import setCurrentTime from '@helpers/dom/setCurrentTime';
import ReactionElement from '@components/chat/reaction';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import apiManagerProxy from '@lib/apiManagerProxy';
import reactionsEqual from '@appManagers/utils/reactions/reactionsEqual';
import wrapSticker from '@components/wrappers/sticker';
import createContextMenu from '@helpers/dom/createContextMenu';
import isTargetAnInput from '@helpers/dom/isTargetAnInput';
import { setQuizHint } from '@components/quizHint';
import { doubleRaf } from '@helpers/schedulers';
import { resolveFirst } from '@solid-primitives/refs';
import { IS_MOBILE } from '@environment/userAgent';
import formatNumber from '@helpers/number/formatNumber';
import callbackify from '@helpers/callbackify';
import { dispatchHeavyAnimationEvent } from '@hooks/useHeavyAnimationCheck';
import deferredPromise from '@helpers/cancellablePromise';
import wrapReply from '@components/wrappers/reply';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import appSidebarRight from '@components/sidebarRight';
import AppStatisticsTab from '@components/sidebarRight/tabs/statistics';
import getStoryRepostInfo from '@appManagers/utils/stories/repostInfo';
import anchorCallback from '@helpers/dom/anchorCallback';
import { ButtonIconTsx } from '@components/buttonIconTsx';
import { IconTsx } from '@components/iconTsx';
import { Transition } from 'solid-transition-group';
import { TransitionGroup } from '@helpers/solid/transitionGroup';
import makeGoogleMapsUrl from '@helpers/makeGoogleMapsUrl';
import createMiddleware from '@helpers/solid/createMiddleware';
import showTooltip from '@components/tooltip';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import wrapUrl from '@lib/richTextProcessor/wrapUrl';
import { showStoryReport } from '@components/popups/reportAd';
import { useAppSettings } from '@stores/appSettings';
import showStoriesStealthModePopup from '@components/popups/storiesStealthMode';
import { useAppConfig } from '@stores/appState';
import { wrapStoriesStealthModeDuration } from '@components/wrappers/wrapDuration';
import { handleShareStory } from './share';
import createListenerSetter from '@helpers/solid/createListenerSetter';
export const STORY_DURATION = 5e3;
const STORY_HEADER_AVATAR_SIZE = 32;
const STORY_SCALE_SMALL = 0.33;
const STORIES_PRESERVE = 2;
const STORIES_PRESERVE_HIDDEN = 2;
const STORY_REPOST_ICON = 'storyrepost';
let CHANGELOG_PEER_ID = SERVICE_PEER_ID;
rootScope.addEventListener('app_config', (appConfig) => {
    const userId = appConfig.stories_changelog_user_id;
    CHANGELOG_PEER_ID = userId ? userId.toPeerId(false) : SERVICE_PEER_ID;
});
const x = new OverlayClickHandler(undefined, true);
const StorySlides = (props) => {
    let storyIndex, storiesForSlides;
    if (props.splitByDays) {
        const getStoryDateTimestamp = (storyItem) => {
            const timestamp = storyItem.date;
            const date = new Date(timestamp * 1000);
            date.setHours(0, 0, 0);
            return date.getTime();
        };
        const storiesSplittedByDays = createMemo(() => {
            const stories = props.state.stories;
            const days = {};
            stories.forEach((story) => {
                var _a;
                const dateTimestamp = getStoryDateTimestamp(story);
                ((_a = days[dateTimestamp]) !== null && _a !== void 0 ? _a : (days[dateTimestamp] = [])).push(story);
            });
            return days;
        });
        storiesForSlides = createMemo(() => {
            const days = storiesSplittedByDays();
            const story = props.currentStory();
            const dateTimestamp = getStoryDateTimestamp(story);
            return days[dateTimestamp];
        });
        storyIndex = createMemo(() => {
            const story = props.currentStory();
            const stories = storiesForSlides();
            // return props.state.index;
            return stories.indexOf(story);
        });
    }
    else {
        storiesForSlides = () => props.state.stories;
        storyIndex = () => props.state.index;
    }
    const slides = (<For each={storiesForSlides()}>
      {(_, i) => <StorySlide {...mergeProps(props, { slideIndex: i, storyIndex })}/>}
    </For>);
    return slides;
};
const StorySlide = (props) => {
    const [progress, setProgress] = createSignal(0);
    const [stories] = useStories();
    const calculateAndSetProgress = () => {
        const elapsedTime = Date.now() - stories.startTime;
        const progress = elapsedTime / stories.storyDuration;
        setProgress(progress);
    };
    const onTick = () => {
        if (stories.peer !== props.state ||
            props.storyIndex() !== props.slideIndex() ||
            stories.paused) {
            onPause();
            return false;
        }
        // if(stories.paused) {
        //   return true;
        // }
        calculateAndSetProgress();
        return true;
    };
    const onPause = () => {
        cancelAnimationByKey(ret);
    };
    const onPlay = () => {
        animateSingle(onTick, ret);
    };
    createEffect(() => {
        if (stories.peer !== props.state) {
            onPause();
            return;
        }
        createEffect(on(// on story change
        () => [props.storyIndex(), props.slideIndex()], ([storyIndex, slideIndex]) => {
            const isActive = storyIndex === slideIndex;
            if (isActive) {
                setProgress(undefined);
                createEffect(() => {
                    if (stories.paused || stories.buffering) {
                        onPause();
                    }
                    else {
                        onPlay();
                    }
                });
            }
            else {
                onPause();
                setProgress(storyIndex > slideIndex ? 1 : undefined);
            }
        }));
    });
    const ret = (<div class={styles.ViewerStorySlidesSlide} 
    // classList={{[styles.active]: index() > slideIndex()}}
    style={progress() !== undefined ? { '--progress': Math.min(100, progress() * 100) + '%' } : {}}/>);
    return ret;
};
const DEFAULT_REACTION_EMOTICON = '❤';
const isDefaultReaction = (reaction) => (reaction === null || reaction === void 0 ? void 0 : reaction.emoticon) === DEFAULT_REACTION_EMOTICON;
const StoryInput = (props) => {
    const [stories, actions] = useStories();
    const [focused, setFocused] = props.focusedSignal;
    const [inputEmpty, setInputEmpty] = props.inputEmptySignal;
    const [inputMenuOpen, setInputMenuOpen] = props.inputMenuOpenSignal;
    const [recording, setRecording] = createSignal(false);
    const middlewareHelper = createMiddleware();
    const middleware = middlewareHelper.get();
    const chat = new Chat(appImManager, rootScope.managers, false, { elements: true, sharedMedia: true });
    chat.setType(ChatType.Stories);
    chat.isStandalone = true;
    const onReactionClick = () => __awaiter(void 0, void 0, void 0, function* () {
        const story = props.currentStory();
        const isNewReaction = !story.sent_reaction;
        const reaction = !isNewReaction ? undefined : { _: 'reactionEmoji', emoticon: DEFAULT_REACTION_EMOTICON };
        props.sendReaction({ reaction, target: btnReactionEl });
    });
    let btnReactionEl;
    const btnReaction = (<ButtonIconTsx ref={btnReactionEl} onClick={onReactionClick} tabIndex={-1} class="btn-circle btn-reaction chat-input-secondary-button chat-secondary-button" noRipple={true}>
      {props.reaction()}
    </ButtonIconTsx>);
    const input = chat.input = new ChatInput(chat, appImManager, rootScope.managers, 'stories-input');
    input.noRipple = true;
    input.btnReaction = btnReactionEl;
    input.excludeParts = {
        replyMarkup: true,
        scheduled: true,
        downButton: true,
        reply: true,
        forwardOptions: true,
        mentionButton: true,
        attachMenu: true,
        commandsHelper: true,
        botCommands: true,
        emoticons: IS_MOBILE
    };
    input.globalMentions = true;
    input.getMiddleware = (...args) => middleware.create().get(...args);
    // const onMouseDown = (e: MouseEvent) => {
    //   if(
    //     focused() &&
    //     !findUpClassName(e.target, styles.ViewerStoryPrivacy) &&
    //     !findUpClassName(e.target, 'btn-icon') &&
    //     !findUpClassName(e.target, styles.small) &&
    //     !findUpAsChild(e.target as HTMLElement, input.emoticonsDropdown.getElement())
    //   ) {
    //     document.addEventListener('click', cancelEvent, {capture: true, once: true});
    //   }
    //   onFocusChange(false);
    // };
    const onClick = (e) => {
        // if(!inputEmpty()) {
        //   return;
        // }
        const target = e.target;
        const good = !findUpClassName(target, styles.ViewerStoryReactions) && (findUpClassName(target, styles.ViewerStory) ||
            target.classList.contains(styles.Viewer));
        if (!good) {
            return;
        }
        cancelEvent(e);
        setFocused(false);
    };
    onCleanup(() => {
        if (navigationItem) {
            appNavigationController.removeItem(navigationItem);
            navigationItem = undefined;
        }
    });
    let navigationItem;
    createEffect(on(() => focused(), (focused) => {
        if (focused) {
            playAfterFocus = untrack(() => !stories.paused);
            // document.addEventListener('mousedown', onMouseDown, {capture: true, once: true});
            getAppWindow().document.addEventListener('click', onClick, { capture: true });
            appNavigationController.pushItem(navigationItem = {
                type: 'stories-focus',
                onPop: () => {
                    setFocused(false);
                }
            });
        }
        else {
            // document.removeEventListener('mousedown', onMouseDown, {capture: true});
            getAppWindow().document.removeEventListener('click', onClick, { capture: true });
            appNavigationController.removeItem(navigationItem);
            navigationItem = undefined;
        }
        actions.toggle(focused ? false : playAfterFocus);
        input.freezeFocused(focused);
        input.chatInput.classList.toggle('is-focused', focused);
        // input.setShrinking(!focused);
    }, { defer: true }));
    let playAfterFocus = false;
    input.onFocusChange = (_focused) => {
        if (input.emoticonsDropdown.isActive()) {
            return;
        }
        if (!_focused) {
            return;
        }
        setFocused(_focused);
    };
    let playAfter = false;
    const onMenuToggle = (open) => {
        if (open) {
            playAfter = !stories.paused;
        }
        actions.toggle(open ? false : playAfter);
        setInputMenuOpen(open);
    };
    input.onMenuToggle /*  = input.onRecording */ = onMenuToggle;
    input.construct();
    input.constructPeerHelpers();
    // input.setShrinking(true);
    // input.chatInput.classList.add(styles.hideOnSmall);
    // input.rowsWrapper.classList.add('night');
    input.messageInput.dataset.textColor = 'white';
    createEffect(() => {
        if (props.isActive()) {
            const onOpen = () => (onMenuToggle(true) /* , setFocused(true) */, undefined);
            const onClose = () => (onMenuToggle(false) /* , setFocused(false) */, undefined);
            emoticonsDropdown.addEventListener('open', onOpen);
            emoticonsDropdown.addEventListener('close', onClose);
            emoticonsDropdown.chatInput = input;
            onCleanup(() => {
                emoticonsDropdown.removeEventListener('open', onOpen);
                emoticonsDropdown.removeEventListener('close', onClose);
            });
        }
    });
    createEffect(() => {
        input.chatInput.classList.toggle('is-private', !props.isPublic());
        input.setCanForwardStory(props.isPublic());
    });
    createEffect(() => {
        const [_focused, _recording, isPublic] = [focused(), recording(), props.isPublic()];
        const isReactionButtonVisible = !_focused;
        const isMainButtonVisible = _focused ? true : isPublic;
        const isRecordingButtonVisible = _recording;
        const visibleButtons = Math.min(2, [
            isReactionButtonVisible,
            isMainButtonVisible,
            isRecordingButtonVisible
        ].reduce((acc, v) => acc + +v, 0));
        const chatInputSize = 48;
        const chatInputBtnSendMargin = 8;
        const chatInputPadding = props.isFull() ? 8 : 0;
        const focusOffset = props.isFull() ? 0 : 135;
        const width = stories.width - (chatInputSize + chatInputBtnSendMargin) * visibleButtons + (_focused ? focusOffset : 0) - chatInputPadding * 2;
        input.rowsWrapper.style.setProperty('width', width + 'px', 'important');
        input.chatInput.classList.toggle('is-focused', _focused);
    });
    const owner = getOwner();
    chat.peerId = props.state.peerId;
    chat.onChangePeer({
        peerId: chat.peerId,
        type: ChatType.Stories
    }, middlewarePromise(middleware)).then(() => {
        if (!middleware())
            return;
        return chat.finishPeerChange({
            peerId: chat.peerId,
            middleware
        });
    }).then(() => {
        if (!middleware())
            return;
        props.setInputReady(true);
        runWithOwner(owner, () => {
            createEffect(() => {
                input.setReplyTo({
                    replyToStoryId: props.currentStory().id
                });
            });
            createEffect(() => __awaiter(void 0, void 0, void 0, function* () {
                JSON.stringify(stories.stealthMode); // * track every key change
                chat.stealthMode = stories.stealthMode;
                input.updateMessageInputPlaceholder(yield input.getPlaceholderParams());
            }));
        });
    });
    onCleanup(() => {
        input.onFocusChange =
            input.onFileSelection =
                input.onMenuToggle =
                    input.onRecording =
                        input.onUpdateSendBtn =
                            input.onMessageSent2 =
                                input.forwardStoryCallback =
                                    undefined;
        middlewareHelper.destroy();
        chat.destroy();
    });
    input.onFileSelection = (promise) => {
        onMenuToggle(true);
        promise.finally(() => {
            onMenuToggle(false);
        });
    };
    input.onUpdateSendBtn = (icon) => {
        setInputEmpty(icon === 'record' || icon === 'forward');
    };
    input.onMessageSent2 = () => {
        blurActiveElement();
        setFocused(false);
        props.onMessageSent();
    };
    input.forwardStoryCallback = (e) => {
        props.onShareButtonClick(e, input.btnSendContainer);
    };
    input.onRecording = (recording) => {
        setRecording(recording);
    };
    return input.chatInput;
};
const JOINER = ' • ';
const renderStoryReaction = (props) => __awaiter(void 0, void 0, void 0, function* () {
    let doc;
    const { reaction, div, size, textColor, play, uReaction } = props;
    const isCustomEmoji = reaction._ === 'reactionCustomEmoji';
    const middleware = createMiddleware().get();
    uReaction(null);
    let availableReaction;
    if (isCustomEmoji) {
        const result = yield rootScope.managers.acknowledged.appEmojiManager.getCustomEmojiDocument(reaction.document_id);
        if (!middleware())
            return;
        if (!result.cached) {
            uReaction();
        }
        doc = yield result.result;
        availableReaction = apiManagerProxy.getReaction(doc.stickerEmojiRaw);
    }
    else {
        const availableReactionsResult = apiManagerProxy.getAvailableReactions();
        if (availableReactionsResult instanceof Promise) {
            uReaction();
        }
        const availableReactions = yield availableReactionsResult;
        if (!middleware())
            return;
        availableReaction = availableReactions.find((availableReaction) => reactionsEqual(reaction, availableReaction));
        doc = /* availableReaction.center_icon ??  */ play ? availableReaction.select_animation : availableReaction.static_icon;
    }
    // preload animation
    availableReaction && callbackify(availableReaction, (availableReaction) => {
        if (availableReaction === null || availableReaction === void 0 ? void 0 : availableReaction.around_animation) {
            appDownloadManager.downloadMedia({
                media: availableReaction.around_animation
            });
        }
    });
    const loadPromises = [];
    yield wrapSticker({
        div,
        doc,
        width: size,
        height: size,
        play,
        // isCustomEmoji,
        textColor,
        middleware,
        loadPromises,
        loop: play || undefined
    });
    yield Promise.all(loadPromises);
    if (!middleware())
        return;
    uReaction(div);
});
const StoryMediaArea = (props) => {
    const [stories, actions] = useStories();
    const { x, y, w, h, rotation } = props.mediaArea.coordinates;
    // const rotation = 10;
    // const w = 100 / stories.width * 100;
    // const h = 100 / stories.height * 100;
    const playingMemo = createMemo((prev) => prev || (props.isActive() && stories.startTime));
    const [children, setChildren] = createSignal();
    const isLocation = createMemo(() => props.mediaArea._ === 'mediaAreaGeoPoint' || props.mediaArea._ === 'mediaAreaVenue');
    const isReaction = createMemo(() => props.mediaArea._ === 'mediaAreaSuggestedReaction');
    const isPost = createMemo(() => props.mediaArea._ === 'mediaAreaChannelPost');
    const isLink = createMemo(() => props.mediaArea._ === 'mediaAreaUrl');
    const onLocationClick = () => __awaiter(void 0, void 0, void 0, function* () {
        const geoPoint = props.mediaArea.geo;
        const href = makeGoogleMapsUrl(geoPoint);
        const onAnchorClick = (e) => __awaiter(void 0, void 0, void 0, function* () {
            if (ignoreClickEvent) {
                ignoreClickEvent = false;
                return;
            }
            hasPopup = true;
            cancelEvent(e);
            try {
                yield confirmationPopup({
                    descriptionLangKey: 'Popup.OpenInGoogleMaps',
                    button: {
                        langKey: 'Open'
                    }
                });
            }
            catch (err) {
                if (wasPlaying) {
                    actions.play();
                }
                return;
            }
            ignoreClickEvent = true;
            a.click();
        });
        let a, ignoreClickEvent = false, hasPopup;
        (<a ref={a} href={href} onClick={onAnchorClick}>
        {i18n('StoryViewLocation')}
      </a>);
        setBlankToAnchor(a);
        const wasPlaying = !stories.paused;
        actions.pause();
        const { close } = showTooltip({
            element: div,
            vertical: 'top',
            textElement: a,
            centerVertically: !!rotation,
            onClose: () => {
                if (hasPopup) {
                    hasPopup = false;
                    return;
                }
                if (wasPlaying) {
                    actions.play();
                }
            }
        });
        props.setTooltipCloseCallback(() => close);
    });
    const onReactionClick = () => {
        const mediaArea = props.mediaArea;
        const size = stories.width * w / 100;
        const multiplier = 2.6875;
        props.sendReaction({
            reaction: mediaArea.reaction,
            target: div,
            sizes: {
                genericEffect: size * 0.375,
                genericEffectSize: size * 1.5,
                size,
                effectSize: size * multiplier
            },
            textColor: mediaArea.pFlags.dark ? 'white' : undefined,
            fireSame: true
        });
    };
    const showNotCenteredTooltip = (_props) => {
        const a = anchorCallback(() => {
            close();
            _props.callback();
        });
        a.append(_props.text);
        const wasPlaying = !stories.paused;
        actions.pause();
        const { close } = showTooltip({
            element: div,
            vertical: 'top',
            textElement: a,
            centerVertically: false,
            onClose: () => {
                if (wasPlaying) {
                    actions.play();
                }
            }
        });
        props.setTooltipCloseCallback(() => close);
    };
    const onPostClick = () => {
        const openPost = () => {
            props.close(() => {
                const mediaArea = props.mediaArea;
                appImManager.setInnerPeer({
                    peerId: mediaArea.channel_id.toPeerId(true),
                    lastMsgId: mediaArea.msg_id
                });
            });
        };
        showNotCenteredTooltip({
            callback: openPost,
            text: i18n('Story.ViewPost')
        });
    };
    const onLinkClick = () => {
        showNotCenteredTooltip({
            callback: () => {
                const url = props.mediaArea.url;
                if (wrapUrl(url).onclick) {
                    props.close(() => {
                        appImManager.openUrl(url);
                    });
                }
                else {
                    safeWindowOpen(url);
                }
            },
            text: i18n('OpenUrlTitle')
        });
    };
    const onClick = (e) => {
        if (!props.isActive()) {
            return;
        }
        cancelEvent(e);
        onTypeClick(e);
    };
    const renderReaction = (mediaArea) => {
        const reaction = mediaArea.reaction;
        const [count, setCount] = createSignal(0);
        const uReaction = createUnifiedSignal();
        const size = stories.width * w / 100 * 0.72;
        let div;
        (<div ref={div} class={classNames(styles.ViewerStoryMediaAreaReactionInner, count() && styles.hasCount)}/>);
        renderStoryReaction({
            reaction,
            uReaction,
            div,
            size,
            textColor: mediaArea.pFlags.dark ? 'white' : undefined,
            play: true
        });
        createRenderEffect(() => {
            var _a;
            const views = props.story.views;
            const reactions = views === null || views === void 0 ? void 0 : views.reactions;
            const reactionCount = reactions === null || reactions === void 0 ? void 0 : reactions.find((reactionCount) => reactionsEqual(reactionCount.reaction, reaction));
            setCount((_a = reactionCount === null || reactionCount === void 0 ? void 0 : reactionCount.count) !== null && _a !== void 0 ? _a : 0);
        });
        createEffect(() => {
            const element = uReaction();
            if (element === null) {
                return;
            }
            setChildren((<>
          <div class={classNames(styles.ViewerStoryMediaAreaReactionBubbles, mediaArea.pFlags.dark && styles.dark, count() && styles.hasCount)}>
            <div class={styles.ViewerStoryMediaAreaReactionBubble}></div>
            <div class={classNames(styles.ViewerStoryMediaAreaReactionBubble, styles.small)}></div>
          </div>
          {element}
          <div class={classNames(styles.ViewerStoryMediaAreaReactionCount, mediaArea.pFlags.dark && styles.dark, count() && styles.hasCount)} 
            // style={{'font-size': size * .275 + 'px'}}
            style={{ 'font-size': `calc(var(--stories-width) * ${w / 100 * 0.72 * .275})` }}>
            {count() ? formatNumber(count(), 1) : ''}
          </div>
        </>));
            props.setReady(true);
        });
    };
    let onTypeClick;
    if (isReaction()) {
        onTypeClick = onReactionClick;
        renderReaction(props.mediaArea);
    }
    else if (isLocation()) {
        onTypeClick = onLocationClick;
        props.setReady(true);
    }
    else if (isPost()) {
        onTypeClick = onPostClick;
        props.setReady(true);
    }
    else if (isLink()) {
        onTypeClick = onLinkClick;
        props.setReady(true);
    }
    else {
        props.setReady(true);
    }
    let div;
    return (<div ref={div} class={classNames(styles.ViewerStoryMediaArea, ...(isLocation() ? [
            playingMemo() && 'shimmer',
            'shimmer-bright',
            'shimmer-once'
        ] : []), ...(isReaction() ? [
            styles.ViewerStoryMediaAreaReaction
        ] : []))} style={`left: ${x}%; top: ${y}%; width: ${w}%; height: ${h}%; --rotate: ${rotation}deg`} onClick={onClick}>
      {children()}
    </div>);
};
const Stories = (props) => {
    var _a, _b, _c, _d;
    const avatar = AvatarNew({
        size: STORY_HEADER_AVATAR_SIZE,
        peerId: props.state.peerId,
        isDialog: false
    });
    avatar.node.classList.add(styles.ViewerStoryHeaderAvatar);
    const isMe = rootScope.myId === props.state.peerId;
    const peerTitle = !isMe && new PeerTitle();
    let peerTitleElement;
    if (peerTitle) {
        peerTitle.update({ peerId: props.state.peerId, dialog: false });
        peerTitleElement = peerTitle.element;
    }
    else {
        peerTitleElement = i18n('YourStory');
    }
    peerTitleElement.classList.add(styles.ViewerStoryHeaderName);
    // * `wasPlaying` is resolved in the body, not as a parameter default: the production
    // * minifier binds a closure variable read from a parameter default to the wrong symbol
    const wasPlayingOr = (wasPlaying) => wasPlaying !== null && wasPlaying !== void 0 ? wasPlaying : !stories.paused;
    const bindOnAnyPopupClose = (wasPlaying) => {
        const _wasPlaying = wasPlayingOr(wasPlaying);
        return () => onAnyPopupClose(_wasPlaying);
    };
    const onAnyPopupClose = (wasPlaying) => {
        if (wasPlaying) {
            actions.play();
        }
    };
    const onShareClick = (_wasPlaying) => {
        const wasPlaying = wasPlayingOr(_wasPlaying);
        actions.pause();
        handleShareStory({
            story: currentStory(),
            peerId: props.state.peerId,
            onSend: (toPeerId) => __awaiter(void 0, void 0, void 0, function* () {
                showMessageSentTooltip(i18n(toPeerId === rootScope.myId ? 'StorySharedToSavedMessages' : 'StorySharedTo', [yield wrapPeerTitle({ peerId: toPeerId })]));
            }),
            onClose: bindOnAnyPopupClose(wasPlaying)
        });
    };
    const onShareButtonClick = (e, listenTo) => {
        const story = currentStory();
        if (story.pFlags.noforwards) {
            const { open } = createContextMenu(Object.assign({ buttons: [{
                        icon: 'link',
                        text: 'CopyLink',
                        onClick: copyLink
                    }], listenTo: listenTo }, topMenuOptions));
            open(e);
        }
        else {
            onShareClick();
        }
    };
    const avatarInfo = AvatarNew({
        size: 162 /* 54 */,
        peerId: props.state.peerId,
        isDialog: false,
        withStories: true,
        storyColors: {
            read: 'rgba(255, 255, 255, .3)'
        }
    });
    avatarInfo.node.classList.add(styles.ViewerStoryInfoAvatar);
    let peerTitleInfoElement;
    if (isMe) {
        peerTitleInfoElement = i18n('MyStory');
    }
    else {
        const peerTitleInfo = new PeerTitle();
        peerTitleInfo.update({ peerId: props.state.peerId, dialog: false, onlyFirstName: true });
        peerTitleInfoElement = peerTitleInfo.element;
    }
    peerTitleInfoElement.classList.add(styles.ViewerStoryInfoName);
    const [stories, actions] = useStories();
    const [content, setContent] = createSignal();
    const [videoDuration, setVideoDuration] = createSignal();
    const [caption, setCaption] = createSignal();
    const [repost, setRepost] = createSignal();
    const [reaction, setReaction] = createSignal();
    const [captionOpacity, setCaptionOpacity] = createSignal(0);
    const [captionActive, setCaptionActive] = createSignal(false);
    const [date, setDate] = createSignal();
    const [loading, setLoading] = createSignal(false);
    const [canShareStory, setCanShareStory] = createSignal();
    const focusedSignal = createSignal(false);
    const sendingReactionSignal = createSignal();
    const inputEmptySignal = createSignal(true);
    const inputMenuOpenSignal = createSignal(false);
    const isPublicSignal = createSignal(false);
    const [focused, setFocused] = focusedSignal;
    const [sendingReaction, setSendingReaction] = sendingReactionSignal;
    const [inputEmpty] = inputEmptySignal;
    const [inputMenuOpen] = inputMenuOpenSignal;
    const [isPublic, setIsPublic] = isPublicSignal;
    const [noSound, setNoSound] = createSignal(false);
    const [sliding, setSliding] = props.transitionSignal;
    const [privacyType, setPrivacyType] = createSignal();
    const [mediaAreas, setMediaAreas] = createSignal();
    const [stackedAvatars, setStackedAvatars] = createSignal();
    const [tooltipCloseCallback, setTooltipCloseCallback] = createSignal();
    const [reactionsMenu, setReactionsMenu] = createSignal();
    const currentStory = createMemo(() => props.state.stories[props.state.index]);
    const isExpired = createMemo(() => {
        const story = currentStory();
        const expireDate = story.expire_date;
        if (!expireDate)
            return false;
        return expireDate <= tsNow(true);
    });
    const isActive = createMemo(() => stories.peer === props.state);
    const [forceReaction, setForceReaction] = createSignal(false, { equals: false });
    let currentStoryMiddleware;
    createEffect(() => {
        currentStory();
        currentStoryMiddleware = createMiddleware().get();
    });
    const fireReactionAnimation = (reaction, params = untrack(() => sendingReaction())) => {
        var _a;
        if (!params || params.target === storyDiv) {
            return;
        }
        const sizes = (_a = params.sizes) !== null && _a !== void 0 ? _a : {
            genericEffect: 26,
            genericEffectSize: 100,
            size: 22 + 18,
            effectSize: 80
        };
        ReactionElement.fireAroundAnimation({
            middleware: params.fireSame ? currentStoryMiddleware : createMiddleware().get(),
            reaction,
            sizes,
            stickerContainer: params.target,
            cache: params.fireSame ? {} : params.target,
            textColor: params.textColor
        });
    };
    createEffect(() => {
        const reaction = currentStory().sent_reaction;
        if (!reaction) {
            return;
        }
        // ! DO NOT REMOVE ! it handles update, since I don't observe any property in reaction
        reaction === null || reaction === void 0 ? void 0 : reaction.document_id;
        forceReaction();
        fireReactionAnimation(reaction);
    });
    const sendReaction = (params) => __awaiter(void 0, void 0, void 0, function* () {
        let { reaction } = params;
        const peerId = props.state.peerId;
        const story = currentStory();
        const storyId = story.id;
        const sentReaction = story.sent_reaction;
        // * wait for picker
        if (reaction instanceof Promise) {
            reaction = yield reaction;
            if (!reaction) {
                return;
            }
        }
        const isNewReaction = !reactionsEqual(sentReaction, reaction);
        if (!isNewReaction && !params.fireSame) {
            reaction = undefined;
        }
        setFocused(false);
        setSendingReaction(params);
        if (!isNewReaction && params.fireSame) {
            setForceReaction(true);
        }
        yield rootScope.managers.acknowledged.appStoriesManager.sendReaction(peerId, storyId, unwrap(reaction));
        setSendingReaction();
    });
    const createReactionsMenu = () => {
        const [inited, setInited] = createSignal(false);
        const middleware = createMiddleware().get();
        const menu = new ChatReactionsMenu({
            managers: rootScope.managers,
            type: 'horizontal',
            middleware,
            onFinish: (reaction) => sendReaction({ reaction, target: storyDiv }),
            size: 36,
            openSide: 'top',
            getOpenPosition: () => undefined,
            noMoreButton: true
        });
        menu.widthContainer.classList.add(styles.ViewerStoryReactions);
        menu.init().finally(() => {
            setInited(true);
        });
        let timeout;
        createEffect(() => {
            if (!inited()) {
                return;
            }
            const isVisible = shouldMenuBeVisible();
            menu.widthContainer.classList.toggle('is-visible', isVisible);
            if (!isVisible) {
                timeout = window.setTimeout(() => {
                    setReactionsMenu();
                    menu.cleanup();
                }, liteMode.isAvailable('animations') ? 200 : 0);
            }
            else {
                clearTimeout(timeout);
            }
        });
        setReactionsMenu(menu);
    };
    const shouldMenuBeVisible = () => focused() && inputEmpty() && !inputMenuOpen();
    const haveToCreateMenu = createMemo(() => {
        return reactionsMenu() ? true : shouldMenuBeVisible();
    });
    createEffect(() => {
        if (haveToCreateMenu()) {
            createReactionsMenu();
        }
    });
    const setVideoListeners = (video) => {
        let cleaned = false;
        onCleanup(() => {
            cleaned = true;
            video.pause();
            // video.src = '';
            // video.load();
            video.removeEventListener('waiting', onWaiting);
            video.removeEventListener('canplay', onCanPlay);
        });
        const onCanPlay = () => {
            setLoading(false);
            if (isActive()) {
                actions.setBuffering(false);
            }
        };
        const onWaiting = () => {
            const loading = video.networkState === video.NETWORK_LOADING;
            const isntEnoughData = video.readyState < video.HAVE_FUTURE_DATA;
            if (loading && isntEnoughData) {
                setLoading(true);
                if (isActive()) {
                    actions.setBuffering(true);
                }
                video.addEventListener('canplay', onCanPlay, { once: true });
            }
        };
        const reset = () => {
            if (!video.currentTime) {
                return;
            }
            setCurrentTime(video, 0);
        };
        video.addEventListener('waiting', onWaiting);
        onCleanup(() => {
            if (stories.buffering) {
                actions.setBuffering(false);
            }
        });
        // pause the video on viewer pause or story change
        createEffect(() => {
            if (stories.paused || !isActive()) {
                video.pause();
            }
            else {
                video.play();
            }
        });
        const onFirstActive = () => {
            // seek to start on story change
            createEffect(on(() => [/* props.state.index,  */ isActive()], ([/* index,  */ isActive]) => {
                if (isActive) {
                    return;
                }
                reset();
            }));
            createEffect(() => {
                video.muted = stories.muted;
            });
        };
        if (isActive()) {
            onFirstActive();
        }
        else {
            createReaction(onFirstActive)(() => isActive());
        }
        const story = untrack(() => currentStory());
        createEffect(() => {
            if (isActive() && !stories.startTime && currentStory() === story) {
                reset();
            }
        });
        if (!untrack(noSound)) {
            const [appSettings, setAppSettings] = useAppSettings();
            if (!cleaned && !appSettings.seenTooltips.storySound) {
                const playingMemo = createMemo((prev) => prev || (isActive() && stories.startTime));
                createEffect(() => {
                    if (playingMemo()) {
                        const { close } = showTooltip(Object.assign(Object.assign({}, muteTooltipOptions), { textElement: i18n('Story.SoundTooltip') }));
                        setTooltipCloseCallback(() => close);
                    }
                });
                setAppSettings('seenTooltips', 'storySound', true);
            }
        }
    };
    const setStoryMeta = (story) => {
        let privacyType = getStoryPrivacyType(story);
        if ( /* !isMe &&  */privacyType === 'public') {
            privacyType = undefined;
        }
        const messageMedia = unwrap(story.media);
        const document = messageMedia === null || messageMedia === void 0 ? void 0 : messageMedia.document;
        const videoAttribute = document && document.attributes.find((attribute) => attribute._ === 'documentAttributeVideo');
        const noSound = videoAttribute ? !!videoAttribute.pFlags.nosound : false;
        const videoDuration = videoAttribute === null || videoAttribute === void 0 ? void 0 : videoAttribute.duration;
        const date = story.date;
        const edited = story.pFlags.edited;
        const isPublic = !!story.pFlags.public;
        const peer = apiManagerProxy.getPeer(props.state.peerId);
        const usernames = getPeerActiveUsernames(peer);
        setPrivacyType(privacyType);
        setDate({ timestamp: date, edited });
        setNoSound(noSound);
        setVideoDuration(videoDuration && (videoDuration * 1000));
        setIsPublic(isPublic);
        setCanShareStory(isPublic && (!story.pFlags.noforwards || !!usernames[0]));
        // shareButton.classList.toggle('hide', !isPublic);
    };
    const setStory = (story) => __awaiter(void 0, void 0, void 0, function* () {
        var _a;
        setLoading(true);
        if (story._ !== 'storyItem') {
            setStackedAvatars();
            setContent();
            setCaption();
            setReaction();
            setMediaAreas();
            setRepost();
            setStoryMeta(story);
            rootScope.managers.appStoriesManager.getStoryById(props.state.peerId, story.id);
            (_a = props.onReady) === null || _a === void 0 ? void 0 : _a.call(props);
            return;
        }
        const middleware = createMiddleware().get();
        const uStackedAvatars = isMe ? createUnifiedSignal() : undefined;
        const uCaption = createUnifiedSignal();
        const uContent = createUnifiedSignal();
        const uReaction = createUnifiedSignal();
        const uMediaAreas = createUnifiedSignal();
        const uRepost = createUnifiedSignal();
        const recentViewersMemo = isMe ? createMemo((previousRecentViewers) => {
            const views = story.views;
            const recentViewers = views === null || views === void 0 ? void 0 : views.recent_viewers;
            if ((previousRecentViewers === null || previousRecentViewers === void 0 ? void 0 : previousRecentViewers.join()) === (recentViewers === null || recentViewers === void 0 ? void 0 : recentViewers.join())) {
                return previousRecentViewers;
            }
            return recentViewers;
        }) : undefined;
        const getRichTextOptions = (peerId, entities, loadPromises) => {
            return {
                entities,
                middleware,
                textColor: 'white',
                loadPromises,
                passMaskedLinks: CHANGELOG_PEER_ID === peerId
            };
        };
        isMe && createEffect(() => __awaiter(void 0, void 0, void 0, function* () {
            let stackedAvatars;
            const recentViewers = recentViewersMemo();
            if (recentViewers === null || recentViewers === void 0 ? void 0 : recentViewers.length) {
                stackedAvatars = new StackedAvatars({
                    avatarSize: 30,
                    middleware
                });
                const peerIds = recentViewers.map((userId) => {
                    return userId.toPeerId(false);
                });
                uStackedAvatars(null);
                yield stackedAvatars.render(peerIds);
                if (!middleware()) {
                    return;
                }
            }
            uStackedAvatars(stackedAvatars);
        }));
        createEffect(() => __awaiter(void 0, void 0, void 0, function* () {
            let captionNode;
            const { caption, entities } = story;
            if (caption === null || caption === void 0 ? void 0 : caption.trim()) {
                const loadPromises = [];
                const { message, totalEntities } = wrapMessageEntities(caption, entities === null || entities === void 0 ? void 0 : entities.slice());
                const wrapped = wrapRichText(message, getRichTextOptions(props.state.peerId, totalEntities, loadPromises));
                uCaption(null);
                yield Promise.all(loadPromises);
                if (!middleware()) {
                    return;
                }
                captionNode = documentFragmentToNodes(wrapped);
            }
            uCaption(captionNode);
        }));
        createEffect(() => {
            const media = untrack(() => getMediaFromMessage(story));
            const mediaId = media.id;
            if (!mediaId) {
                uContent();
                return;
            }
            uContent(null);
            const wrapped = wrapStoryMedia({
                peerId: props.state.peerId,
                storyItem: unwrap(story),
                forViewer: true,
                containerProps: {
                    class: styles.ViewerStoryContentMediaContainer
                },
                childrenClassName: styles.ViewerStoryContentMedia,
                useBlur: 40
            });
            const onReady = () => {
                uContent(wrapped.container);
            };
            const onLoad = () => {
                if (!middleware()) {
                    return;
                }
                setLoading(false);
                untrack(() => playOnOpen());
                // props.onReady?.();
            };
            const onMedia = () => {
                const media = wrapped.media();
                if (media instanceof HTMLVideoElement) {
                    setVideoListeners(media);
                    onMediaLoad(media).then(onLoad);
                }
                else {
                    onLoad();
                }
            };
            createReaction(onReady)(() => wrapped.ready());
            createReaction(onMedia)(() => wrapped.media());
        });
        createEffect(() => {
            let reactionNode;
            const sentReaction = story.sent_reaction;
            const isDefault = isDefaultReaction(sentReaction);
            if (!sentReaction || isDefault) {
                reactionNode = Icon('reactions_filled', ...['btn-reaction-icon', isDefault && 'btn-reaction-default'].filter(Boolean));
                uReaction(reactionNode);
            }
            else {
                const div = document.createElement('div');
                div.classList.add('btn-reaction-sticker', 'night');
                renderStoryReaction({
                    reaction: sentReaction,
                    uReaction,
                    div,
                    size: 26,
                    textColor: 'white',
                    play: false
                });
            }
        });
        createEffect(() => {
            var _a;
            if (!((_a = story.media_areas) === null || _a === void 0 ? void 0 : _a.length)) {
                uMediaAreas();
                return;
            }
            uMediaAreas(null);
            const [allReady, setAllReady] = createSignal(false);
            const [readyCount, setReadyCount] = createSignal(0);
            const mediaAreas = (<For each={story.media_areas}>
          {(mediaArea) => {
                    const [ready, setReady] = createSignal(false);
                    createReaction(() => {
                        setReadyCount((count) => count + 1);
                        if (readyCount() === story.media_areas.length) {
                            setAllReady(true);
                        }
                    })(ready);
                    return (<StoryMediaArea story={story} mediaArea={mediaArea} isActive={isActive} setTooltipCloseCallback={setTooltipCloseCallback} setReady={setReady} sendReaction={sendReaction} close={props.close}/>);
                }}
        </For>);
            createReaction(() => {
                uMediaAreas(mediaAreas);
            })(allReady);
        });
        createEffect(() => __awaiter(void 0, void 0, void 0, function* () {
            const repostInfo = getStoryRepostInfo(story);
            if (!repostInfo) {
                uRepost();
                return;
            }
            const { fwdFrom, mediaAreaChannelPost } = repostInfo;
            uRepost(null);
            const [headerContent, setHeaderContent] = createSignal();
            const [subtitle, setSubtitle] = createSignal();
            const ret = {
                header: (<span class={styles.ViewerStoryHeaderRepost}>
            {headerContent()}
          </span>)
            };
            let fwdFromPeerId, fwdFromName, fwdFromStoryId;
            if (fwdFrom) {
                fwdFromPeerId = fwdFrom.from && getPeerId(fwdFrom.from);
                fwdFromName = fwdFrom.from_name;
                fwdFromStoryId = fwdFrom.story_id;
            }
            else {
                fwdFromPeerId = mediaAreaChannelPost.channel_id.toPeerId(true);
            }
            const peerTitleOptions = {
                peerId: fwdFromPeerId,
                fromName: fwdFromName
            };
            const { node, readyThumbPromise } = avatarNew({
                peerId: fwdFromPeerId,
                peerTitle: fwdFromName,
                size: 16,
                // props: {
                //   class: styles.ViewerStoryHeaderRepostAvatar
                // },
                middleware
            });
            const subtitleElement = (<span>{subtitle()}</span>);
            const processStoryPromise = (promise, cached) => __awaiter(void 0, void 0, void 0, function* () {
                var _a;
                const storyItem = yield promise;
                if (!middleware()) {
                    return;
                }
                if (cached && !storyItem.caption) {
                    setSubtitle(i18n('Story'));
                    return;
                }
                const loadPromises = [];
                const { message, totalEntities } = wrapMessageEntities(storyItem.caption, (_a = storyItem.entities) === null || _a === void 0 ? void 0 : _a.slice());
                const wrapped = wrapRichText(message, getRichTextOptions(fwdFromPeerId, totalEntities, loadPromises));
                yield Promise.all(loadPromises);
                if (!middleware()) {
                    return;
                }
                setSubtitle(documentFragmentToNodes(wrapped));
            });
            const storyPromise = fwdFromStoryId && rootScope.managers.acknowledged.appStoriesManager.getStoryById(fwdFromPeerId, fwdFromStoryId).then((ackedResult) => __awaiter(void 0, void 0, void 0, function* () {
                const promise = processStoryPromise(ackedResult.result, ackedResult.cached);
                if (!ackedResult.cached) {
                    setSubtitle(i18n('Story'));
                    return;
                }
                return promise;
            }));
            const [reply, headerPeerTitle, headerAvatar] = yield Promise.all([
                wrapPeerTitle(peerTitleOptions).then((peerTitle) => __awaiter(void 0, void 0, void 0, function* () {
                    const title = document.createDocumentFragment();
                    if (fwdFromPeerId) {
                        const isBroadcast = yield rootScope.managers.appPeersManager.isBroadcast(fwdFromPeerId);
                        const icon = Icon(isBroadcast ? 'newchannel_filled' : (fwdFromPeerId.isUser() ? 'newprivate_filled' : 'group_filled'), 'inline-icon', 'reply-title-icon', 'with-margin');
                        title.append(icon);
                    }
                    title.append(peerTitle);
                    if (fwdFromName || mediaAreaChannelPost) {
                        const container = document.createElement('div');
                        container.classList.add(styles.ViewerStoryRepostSmall);
                        container.append(title);
                        return container;
                    }
                    const { container, fillPromise } = wrapReply({
                        title,
                        subtitle: subtitleElement,
                        useHighlightingColor: true,
                        setColorPeerId: fwdFromPeerId
                    });
                    yield fillPromise;
                    return container;
                })),
                wrapPeerTitle(peerTitleOptions),
                readyThumbPromise.then(() => node),
                storyPromise
            ]);
            if (!middleware())
                return;
            headerPeerTitle.classList.add(styles.ViewerStoryHeaderRepostTitle);
            reply.classList.add(styles.ViewerStoryRepost);
            ret.reply = reply;
            setHeaderContent([
                Icon(STORY_REPOST_ICON, styles.ViewerStoryHeaderRepostIcon),
                headerAvatar,
                headerPeerTitle
            ]);
            uRepost(ret);
        }));
        createEffect(on(() => [inputReady(), uStackedAvatars === null || uStackedAvatars === void 0 ? void 0 : uStackedAvatars(), uCaption(), uContent(), uReaction === null || uReaction === void 0 ? void 0 : uReaction(), uMediaAreas(), uRepost()], ([inputReady, ...u]) => {
            var _a;
            if (!inputReady || u.some((v) => v === null)) {
                return;
            }
            const [stackedAvatars, caption, content, reaction, mediaAreas, repost] = u;
            setStackedAvatars(stackedAvatars);
            setCaption(caption);
            setContent(content);
            setReaction(reaction);
            setMediaAreas(mediaAreas);
            setRepost(repost);
            (_a = props.onReady) === null || _a === void 0 ? void 0 : _a.call(props);
            createEffect(() => {
                setStoryMeta(story);
            });
        }, { defer: true }));
    });
    createEffect(() => {
        const story = currentStory();
        setCaptionOpacity(0);
        setCaptionActive(false);
        createEffect(() => {
            setStory(story);
        });
        // createEffect(on( // on story update
        //   () => story._,
        //   () => {
        //     setStory(unwrap(story), hasViewer);
        //   }
        // ));
    });
    const pollViewedStories = () => {
        if (!pollViewedStoriesSet.size) {
            return;
        }
        const ids = Array.from(pollViewedStoriesSet);
        pollViewedStoriesSet.clear();
        rootScope.managers.appStoriesManager.getStoriesById(props.state.peerId, ids, true);
    };
    const pollViewedStoriesSet = new Set();
    let pollViewedStoriesInterval;
    createEffect(() => {
        if (isActive()) {
            pollViewedStoriesInterval = window.setInterval(pollViewedStories, 60e3);
            createEffect(() => {
                pollViewedStoriesSet.add(currentStory().id);
            });
        }
        else {
            clearInterval(pollViewedStoriesInterval);
        }
    });
    const readStories = (maxId) => {
        if (viewedStories.size) {
            rootScope.managers.appStoriesManager.incrementStoryViews(props.state.peerId, Array.from(viewedStories));
            viewedStories.clear();
        }
        rootScope.managers.appStoriesManager.readStories(props.state.peerId, maxId);
    };
    const viewedStories = new Set();
    const readDebounced = debounce(readStories, 5e3, true, true);
    createEffect(() => {
        if (!isActive()) {
            return;
        }
        let lastId;
        createEffect(() => {
            const story = currentStory();
            if (props.pinned && untrack(() => isExpired()))
                viewedStories.add(story.id);
            readDebounced(lastId = story.id);
        });
        onCleanup(() => {
            if (!readDebounced.isDebounced()) {
                return;
            }
            readDebounced.clearTimeout();
            readStories(lastId);
        });
    });
    const playOnOpen = () => {
        if (!stories.hasViewer || untrack(() => !isActive())) {
            return;
        }
        playOnReady();
    };
    createEffect(playOnOpen); // play on open
    const slides = <StorySlides {...mergeProps(props, { currentStory })}/>;
    let shouldAddTranslateX = true;
    const calculateTranslateX = () => {
        let diff = diffToActive();
        if (!diff) {
            return '0px';
        }
        if (shouldShow() &&
            stories.hasViewer &&
            fadeIn() &&
            shouldAddTranslateX) {
            if (diff > 0)
                ++diff;
            else
                --diff;
        }
        const storyWidth = stories.width;
        const MARGIN = 40;
        const multiplier = diff > 0 ? 1 : -1;
        const smallStoryWidth = storyWidth * STORY_SCALE_SMALL;
        let offset = storyWidth * multiplier;
        const distance = (storyWidth - smallStoryWidth) / 2 - MARGIN;
        offset = (storyWidth - distance) * multiplier;
        if (Math.abs(diff) !== 1) {
            const d = diff - 1 * multiplier;
            offset += d * smallStoryWidth + MARGIN * d;
        }
        return offset + 'px';
    };
    const playOnReady = () => {
        if (untrack(() => loading())) {
            return;
        }
        const activeVideoDuration = untrack(() => videoDuration());
        // * add 0.001 just to differ video and photo stories
        const storyDuration = activeVideoDuration ? activeVideoDuration + 0.001 : STORY_DURATION;
        actions.play(storyDuration);
    };
    // let transitionPromise: CancellablePromise<void>;
    const onTransitionStart = (e) => {
        if (e && e.target !== div) {
            return;
        }
        setSliding(true);
        // transitionPromise = deferredPromise();
    };
    const onTransitionEnd = (e) => {
        if (e && e.target !== div) {
            return;
        }
        shouldAddTranslateX = true;
        setSliding(false);
        // transitionPromise?.resolve();
        if (!isActive()) {
            return;
        }
        playOnReady();
    };
    const toggleMute = (e) => {
        if (noSound()) {
            const { close } = showTooltip(Object.assign(Object.assign({}, muteTooltipOptions), { textElement: i18n('Story.NoSound') }));
            setTooltipCloseCallback(() => close);
            return;
        }
        actions.toggleMute();
    };
    let muteButtonButton;
    const muteButton = (<ButtonIconTsx ref={muteButtonButton} classList={{ [styles.noSound]: noSound() }} icon={stories.muted || noSound() ? 'speakerofffilled' : 'speakerfilled'} onClick={toggleMute}/>);
    const copyLink = () => {
        copyTextToClipboard(`https://t.me/${getPeerActiveUsernames(peer)[0]}/s/${currentStory().id}`);
        toastNew({
            langPackKey: 'LinkCopied'
        });
    };
    const topMenuOptions = {
        onOpenBefore: () => __awaiter(void 0, void 0, void 0, function* () {
            peer = yield rootScope.managers.appStoriesManager.getPeer(props.state.peerId);
            story = currentStory();
            peerId = props.state.peerId;
        }),
        onOpen: () => {
            wasPlaying = !stories.paused;
            actions.pause();
        },
        onCloseAfter: () => {
            if (wasPlaying && !ignoreOnClose) {
                actions.play();
            }
            ignoreOnClose = false;
        }
    };
    // * caption start
    const CAPTION_ACTIVE_THRESHOLD = 0.2;
    createEffect(() => {
        if (!isActive()) {
            return;
        }
        actions.setLoop(videoDuration() !== undefined && captionActive());
    });
    let wasPlayingBeforeCaption;
    const onCaptionScrollTop = (scrollTop) => {
        const progress = Math.min(1, scrollTop / 100);
        const active = progress >= CAPTION_ACTIVE_THRESHOLD;
        setCaptionOpacity(progress);
        setCaptionActive(active);
        // console.log('caption progress', progress);
        if (videoDuration() !== undefined) {
            return;
        }
        if (active) {
            if (wasPlayingBeforeCaption === undefined) {
                wasPlayingBeforeCaption = !stories.paused;
                actions.pause();
            }
        }
        else if (wasPlayingBeforeCaption) {
            wasPlayingBeforeCaption = undefined;
            actions.play();
        }
    };
    let captionScrollable, captionText, scrolling = false;
    const onCaptionScroll = () => {
        if (scrolling) {
            return;
        }
        const scrollTop = captionScrollable.scrollTop;
        onCaptionScrollTop(scrollTop);
    };
    const scrollPath = (path) => {
        const target = Math.max(0, path);
        const startTime = Date.now();
        scrolling = true;
        const story = currentStory();
        animateSingle(() => {
            if (currentStory() !== story) {
                return false;
            }
            const t = Math.min(1, (Date.now() - startTime) / 300);
            const value = easeOutCubicApply(t, 1);
            const currentPath = path * (1 - value);
            const scrollTop = Math.round(target - currentPath);
            captionScrollable.scrollTop = scrollTop;
            onCaptionScrollTop(scrollTop);
            return t < 1;
        }, captionScrollable).finally(() => {
            scrolling = false;
        });
    };
    const onCaptionClick = (e) => {
        if ((captionScrollable.scrollHeight <= captionScrollable.clientHeight) || captionScrollable.scrollTop) {
            return;
        }
        cancelEvent(e);
        // const visibleTextHeight = captionScrollable.clientHeight - captionScrollable.clientWidth * 0.7 - 8;
        const visibleTextHeight = 56;
        const path = Math.min(captionText.scrollHeight - visibleTextHeight, captionScrollable.clientHeight - 60);
        scrollPath(path);
    };
    const captionContainer = (<div ref={captionScrollable} class={classNames('scrollable', 'scrollable-y', 'no-scrollbar', styles.ViewerStoryCaption, repost() && caption() && styles.hasReply)} onScroll={onCaptionScroll}>
      <div ref={captionText} class={classNames('spoilers-container', styles.ViewerStoryCaptionText)} onClick={onCaptionClick}>
        <div class={styles.ViewerStoryCaptionTextCell} dir="auto">
          {(_a = repost()) === null || _a === void 0 ? void 0 : _a.reply}
          {caption()}
        </div>
      </div>
    </div>);
    // * caption end
    const contentItem = (<div class={styles.ViewerStoryContentItem} style={captionOpacity() && { opacity: 1 - captionOpacity() * 0.5 }}>
      {content()}
    </div>);
    const getDateText = () => {
        const { timestamp, edited } = date() || {};
        if (!timestamp) {
            return;
        }
        const elapsedTime = tsNow(true) - timestamp;
        const formatted = formatDuration(elapsedTime);
        const map = {
            [DurationType.Seconds]: 'StoryJustNow',
            [DurationType.Minutes]: 'MinutesShortAgo',
            [DurationType.Hours]: 'HoursShortAgo'
            // [DurationType.Days]: 'DaysShortAgo'
        };
        // if(formatted[0].type === DurationType.Seconds) {
        //   formatted[0] = {
        //     type: DurationType.Minutes,
        //     duration: 0
        //   };
        // }
        const first = formatted[0];
        const key = map[first.type];
        const elements = [];
        if (!key) {
            // return formatFullSentTime(timestamp);
            // elements.push(getFullDate(new Date(timestamp * 1000), {shortYear: true}));
            elements.push(<span>{documentFragmentToNodes(formatFullSentTime(timestamp))}</span>);
        }
        else if (first.type === DurationType.Days && first.duration !== 1) {
            elements.push(formatDateAccordingToTodayNew(new Date(timestamp * 1000)));
        }
        else {
            elements.push(i18n(key, [first.duration]));
        }
        if (edited) {
            elements.push(i18n('EditedMessage'));
        }
        if (repost()) {
            elements.unshift(repost().header);
        }
        let joined = joinElementsWith(elements, JOINER);
        if (repost()) {
            joined = [
                joined[0],
                <span class={styles.ViewerStoryHeaderSecondary}>{joined.slice(1)}</span>
            ];
        }
        return joined;
    };
    const showMessageSentTooltip = (textElement, peerId) => {
        let a;
        if (peerId) {
            a = document.createElement('a');
            a.href = '#';
            a.addEventListener('click', (e) => {
                cancelEvent(e);
                props.close(() => {
                    appImManager.setInnerPeer({ peerId });
                });
            }, { capture: true, passive: false });
            a.append(i18n('ViewInChat'));
        }
        setQuizHint({
            textElement,
            textRight: a,
            appendTo: storyDiv,
            from: 'bottom',
            duration: 3000,
            icon: 'checkround_filled'
        });
    };
    const needStoryInput = props.state.peerId !== CHANGELOG_PEER_ID &&
        props.state.peerId !== rootScope.myId &&
        props.state.peerId.isUser();
    const [inputReady, setInputReady] = createSignal(!needStoryInput);
    const storyInput = needStoryInput &&
        <StoryInput {...mergeProps(props, {
            currentStory,
            isActive,
            focusedSignal,
            inputEmptySignal,
            inputMenuOpenSignal,
            sendReaction,
            isPublic,
            shareStory: onShareClick,
            reaction,
            onShareButtonClick,
            onMessageSent: () => {
                showMessageSentTooltip(i18n('Story.Tooltip.MessageSent'), props.state.peerId);
            },
            setInputReady
        })}/>;
    // * top menu start
    const isPeerArchived = (visible) => __awaiter(void 0, void 0, void 0, function* () {
        const peerId = props.state.peerId;
        if (peerId === rootScope.myId || peerId === CHANGELOG_PEER_ID) {
            return false;
        }
        const [peer, isSubscribed] = yield Promise.all([
            rootScope.managers.appStoriesManager.getPeer(peerId),
            rootScope.managers.appStoriesManager.isSubcribedToPeer(peerId)
        ]);
        const isHidden = !!peer.pFlags.stories_hidden;
        return (visible ? !isHidden : isHidden) && isSubscribed;
    });
    const togglePeerHidden = (hidden) => __awaiter(void 0, void 0, void 0, function* () {
        const peerId = props.state.peerId;
        rootScope.managers.appStoriesManager.toggleStoriesHidden(peerId, hidden);
        toastNew({
            langPackKey: hidden ? 'StoriesMovedToContacts' : 'StoriesMovedToDialogs',
            langPackArguments: [yield wrapPeerTitle({ peerId })]
        });
    });
    const togglePinned = (pinned) => __awaiter(void 0, void 0, void 0, function* () {
        const peerId = props.state.peerId;
        rootScope.managers.appStoriesManager.togglePinned(peerId, currentStory().id, pinned).then(() => {
            toastNew({
                langPackKey: pinned ?
                    (peerId.isUser() ? 'StoryPinnedToProfile' : 'StoryPinnedToPosts') :
                    (peerId.isUser() ? 'StoryArchivedFromProfile' : 'StoryUnpinnedFromPosts')
            });
        });
    });
    let wasPlaying = false, peer, peerId, story, ignoreOnClose = false;
    const btnMenu = ButtonMenuToggle(Object.assign({ buttons: [{
                icon: 'plusround',
                text: 'Story.AddToProfile',
                onClick: () => togglePinned(true),
                verify: () => { var _a; return peerId === rootScope.myId && !((_a = story.pFlags) === null || _a === void 0 ? void 0 : _a.pinned); }
            }, {
                icon: 'crossround',
                text: 'Story.RemoveFromProfile',
                onClick: () => togglePinned(false),
                verify: () => { var _a; return peerId === rootScope.myId && !!((_a = story.pFlags) === null || _a === void 0 ? void 0 : _a.pinned); }
            }, {
                icon: 'plusround',
                text: 'SaveToPosts',
                onClick: () => togglePinned(true),
                verify: () => { var _a; return !peerId.isUser() && !((_a = story.pFlags) === null || _a === void 0 ? void 0 : _a.pinned) && rootScope.managers.appStoriesManager.hasRights(peerId, story.id, 'pin'); }
            }, {
                icon: 'crossround',
                text: 'RemoveFromPosts',
                onClick: () => togglePinned(false),
                verify: () => { var _a; return !peerId.isUser() && !!((_a = story.pFlags) === null || _a === void 0 ? void 0 : _a.pinned) && rootScope.managers.appStoriesManager.hasRights(peerId, story.id, 'pin'); }
            }, {
                icon: 'forward',
                text: 'ShareFile',
                onClick: () => {
                    ignoreOnClose = true;
                    onShareClick(wasPlaying);
                },
                verify: () => {
                    var _a;
                    return !!((_a = story === null || story === void 0 ? void 0 : story.pFlags) === null || _a === void 0 ? void 0 : _a.public) && !story.pFlags.noforwards;
                }
            }, {
                icon: 'link',
                text: 'CopyLink',
                onClick: copyLink,
                verify: () => {
                    if (story._ !== 'storyItem') {
                        return false;
                    }
                    // const appConfig = await rootScope.managers.apiManager.getAppConfig();
                    return (story.pFlags.public /*  || appConfig.stories_export_nopublic_link */) && !!getPeerActiveUsernames(peer)[0];
                }
            }, {
                icon: 'download',
                text: 'MediaViewer.Context.Download',
                onClick: () => {
                    const story = currentStory();
                    const media = getMediaFromMessage(story, true);
                    if (!media) {
                        return;
                    }
                    appDownloadManager.downloadToDisc({ media: unwrap(media) });
                },
                verify: () => {
                    if (props.state.peerId === rootScope.myId) {
                        return true;
                    }
                    const story = currentStory();
                    return !!((story === null || story === void 0 ? void 0 : story._) === 'storyItem' && !story.pFlags.noforwards && rootScope.premium);
                }
            }, {
                icon: 'eyecross_outline',
                text: 'Stories.StealthMode.View',
                onClick: () => {
                    ignoreOnClose = true;
                    const appConfig = useAppConfig();
                    const onAnyPopupClose = bindOnAnyPopupClose(wasPlaying);
                    showStoriesStealthModePopup({
                        onActivate: () => {
                            setQuizHint({
                                title: i18n('Stories.StealthMode.Activated.Title'),
                                textElement: i18n('Stories.StealthMode.Activated.Subtitle', [
                                    wrapStoriesStealthModeDuration(appConfig.stories_stealth_future_period),
                                    wrapStoriesStealthModeDuration(appConfig.stories_stealth_past_period)
                                ]),
                                appendTo: storyDiv,
                                from: 'bottom',
                                duration: 8000,
                                icon: 'checkround_filled'
                            });
                        },
                        onClose: onAnyPopupClose
                    });
                }
            }, {
                icon: 'archive',
                text: 'ArchivePeerStories',
                onClick: () => togglePeerHidden(true),
                verify: () => isPeerArchived(true)
            }, {
                icon: 'unarchive',
                text: 'UnarchiveStories',
                onClick: () => togglePeerHidden(false),
                verify: () => isPeerArchived(false)
            }, {
                icon: 'statistics',
                text: 'ViewStatistics',
                onClick: () => {
                    const storyId = currentStory().id;
                    props.close(() => {
                        setTimeout(() => {
                            appSidebarRight.createTab(AppStatisticsTab).open(peerId.toChatId(), undefined, storyId);
                            appSidebarRight.toggleSidebar(true);
                        }, 0);
                    });
                },
                verify: () => rootScope.managers.appProfileManager.canViewStatistics(peerId)
            }, {
                icon: 'delete danger',
                text: 'Delete',
                onClick: () => __awaiter(void 0, void 0, void 0, function* () {
                    const id = currentStory().id;
                    const peerId = props.state.peerId;
                    ignoreOnClose = true;
                    const onAnyPopupClose = bindOnAnyPopupClose(wasPlaying);
                    try {
                        yield confirmationPopup({
                            titleLangKey: 'DeleteStoryTitle',
                            descriptionLangKey: 'DeleteStorySubtitle',
                            button: {
                                langKey: 'Delete',
                                isDanger: true
                            }
                        });
                    }
                    catch (err) {
                        onAnyPopupClose();
                        return;
                    }
                    rootScope.managers.appStoriesManager.deleteStories(peerId, [id]);
                }),
                verify: () => rootScope.managers.appStoriesManager.hasRights(peerId, story.id, 'delete')
            }, {
                icon: 'flag',
                className: 'danger',
                text: 'ReportChat',
                onClick: () => {
                    ignoreOnClose = true;
                    const onAnyPopupClose = bindOnAnyPopupClose(wasPlaying);
                    showStoryReport(props.state.peerId, [currentStory().id], onAnyPopupClose);
                },
                verify: () => { var _a; return !((_a = story.pFlags) === null || _a === void 0 ? void 0 : _a.out) && props.state.peerId !== CHANGELOG_PEER_ID; }
                // separator: true
            }], direction: 'bottom-left' }, topMenuOptions));
    btnMenu.classList.add('night');
    // * top menu end
    // * privacy icon start
    const privacyIconMap = {
        close: 'star_filled',
        contacts: 'newprivate_filled',
        public: 'newchannel_filled',
        selected: 'newgroup_filled'
    };
    const onPrivacyIconClick = () => __awaiter(void 0, void 0, void 0, function* () {
        const type = privacyType();
        const peerTitle = yield wrapPeerTitle({ peerId: props.state.peerId, onlyFirstName: true });
        const { close } = showTooltip({
            container: headerDiv,
            element: privacyIconElement,
            vertical: 'bottom',
            textElement: i18n(type === 'close' ? 'StoryCloseFriendsHint' : (type === 'selected' ? 'StorySelectedContactsHint' : 'StoryContactsHint'), [peerTitle]),
            paddingX: 13
        });
        setTooltipCloseCallback(() => close);
    });
    createEffect(() => {
        const close = tooltipCloseCallback();
        if (!close) {
            return;
        }
        onCleanup(close);
        createEffect(on(() => [isActive(), currentStory()], () => {
            close();
            setTooltipCloseCallback();
        }, { defer: true }));
    });
    let privacyIconElement;
    const privacyIcon = (<div ref={privacyIconElement} class={classNames(styles.ViewerStoryPrivacy, 'privacy-bg', `privacy-bg-${privacyType()}`)} onClick={() => onPrivacyIconClick()}>
      {Icon(privacyIconMap[privacyType()])}
    </div>);
    // * privacy icon end
    // * my footer start
    const getViews = isMe && (() => {
        var _a, _b;
        const story = currentStory();
        if (story._ !== 'storyItem') {
            return;
        }
        const viewsCount = (_b = (_a = story.views) === null || _a === void 0 ? void 0 : _a.views_count) !== null && _b !== void 0 ? _b : 0;
        if (!viewsCount) {
            const isExpired = story.expire_date <= tsNow(true);
            if (isExpired) {
                return i18n('NobodyViewsArchived');
            }
            else {
                return i18n('NobodyViews');
            }
        }
        else {
            return i18n('Views', [viewsCount]);
        }
    });
    const openViewsList = isMe && (() => {
        let nextOffset;
        const viewsMap = new Map();
        const popup = showPickUserPopup({
            titleLangKey: 'StoryViewers',
            peerType: ['custom'],
            getMoreCustom: (q) => {
                const loadCount = 50;
                return rootScope.managers.appStoriesManager.getStoryViewsList(props.state.peerId, currentStory().id, loadCount, nextOffset, q).then(({ nextOffset: _nextOffset, views }) => {
                    nextOffset = _nextOffset;
                    return {
                        result: views.map((storyView) => {
                            const peerId = storyView.user_id.toPeerId(false);
                            viewsMap.set(peerId, storyView);
                            return peerId;
                        }),
                        isEnd: !nextOffset
                    };
                });
            },
            processElementAfter: (peerId, dialogElement) => {
                const view = viewsMap.get(peerId);
                return processDialogElementForReaction({
                    dialogElement,
                    peerId,
                    date: view.date,
                    isMine: true,
                    middleware: popup.selector.middlewareHelperLoader.get(),
                    reaction: view.reaction
                });
            },
            onSelect: ([obj]) => {
                props.close(() => {
                    appImManager.setInnerPeer(obj);
                });
            },
            placeholder: 'SearchPlaceholder',
            exceptSelf: true,
            meAsSaved: false
        });
    });
    const onDeleteClick = isMe && (() => __awaiter(void 0, void 0, void 0, function* () {
        const peerId = props.state.peerId;
        const storyId = currentStory().id;
        yield confirmationPopup({
            titleLangKey: 'DeleteStoryTitle',
            descriptionLangKey: 'DeleteStorySubtitle',
            button: {
                isDanger: true,
                langKey: 'Delete'
            }
        });
        rootScope.managers.appStoriesManager.deleteStories(peerId, [storyId]);
    }));
    if (isMe) {
        const viewedStories = new Set();
        const getAround = 2;
        let promise;
        const getStoriesViews = () => __awaiter(void 0, void 0, void 0, function* () {
            if (promise) {
                return;
            }
            const story = currentStory();
            const index = props.state.stories.indexOf(story);
            const slice = props.state.stories.slice(Math.max(0, index - getAround), index + getAround);
            slice.forEach((story) => {
                viewedStories.add(story.id);
            });
            const ids = Array.from(viewedStories);
            viewedStories.clear();
            promise = rootScope.managers.appStoriesManager.getStoriesViews(props.state.peerId, ids).then(() => {
                promise = undefined;
            });
            // let's clear after last execution, not before viewer is closed
            if (cleaned) {
                clearInterval(interval);
            }
        });
        const interval = setInterval(getStoriesViews, 10e3);
        createEffect(() => {
            const story = currentStory();
            viewedStories.add(story.id);
        });
        let cleaned = false;
        onCleanup(() => {
            cleaned = true;
        });
        onMount(() => {
            getStoriesViews();
        });
    }
    let footerReactionElement;
    const footer = (isMe || CHANGELOG_PEER_ID === props.state.peerId || !props.state.peerId.isUser()) && (<div class={classNames(styles.ViewerStoryFooter, styles.hideOnSmall, rootScope.myId === props.state.peerId && styles.isMe, CHANGELOG_PEER_ID === props.state.peerId && styles.isChangelog)}>
      {isMe ? (<>
          <div class={styles.ViewerStoryFooterLeft} onClick={openViewsList}>
            {stackedAvatars() && stackedAvatars().container}
            {getViews()}
          </div>
          <div class={styles.ViewerStoryFooterRight}>
            <ButtonIconTsx icon="delete" onClick={onDeleteClick}/>
          </div>
        </>) : (!props.state.peerId.isUser() ? (<>
          <div class={styles.ViewerStoryFooterLeft}>
            <span class={styles.ViewerStoryFooterIcon}>
              {Icon('eye1', styles.ViewerStoryFooterIconIcon)}
              {formatNumber(((_b = currentStory().views) === null || _b === void 0 ? void 0 : _b.views_count) || 1, 1)}
            </span>
          </div>
          <div class={styles.ViewerStoryFooterRight}>
            {canShareStory() && (<ButtonIconTsx icon="forward" onClick={(e) => {
                    onShareButtonClick(e, e.target);
                }}/>)}
            <span ref={footerReactionElement} class={classNames(styles.ViewerStoryFooterIcon, styles.ViewerStoryFooterReaction, currentStory().sent_reaction && styles.isReacted)} onClick={(e) => sendReaction({ reaction: { _: 'reactionEmoji', emoticon: DEFAULT_REACTION_EMOTICON }, target: footerReactionElement.firstElementChild })}>
              <IconTsx icon={currentStory().sent_reaction ? 'reactions_filled' : 'reactions'} class={styles.ViewerStoryFooterIconIcon}></IconTsx>
              {((_c = currentStory().views) === null || _c === void 0 ? void 0 : _c.reactions_count) || 0}
            </span>
          </div>
        </>) : i18n('StoryCantReply'))}
    </div>);
    // * my footer end
    createEffect(on(() => [isActive(), currentStory()], () => {
        if (liteMode.isAvailable('animations')) {
            return;
        }
        untrack(() => {
            onTransitionStart();
            onTransitionEnd();
        });
    }));
    // createEffect(() => {
    //   if(stories.peer && !liteMode.isAvailable('animations')) {
    //     untrack(() => {
    //       onTransitionStart();
    //       onTransitionEnd();
    //     });
    //   }
    // });
    const onProfileClick = (e) => {
        // * I'm handling it elsewhere
        if (findUpClassName(e.target, styles.ViewerStoryHeaderRepost)) {
            return;
        }
        const peerId = props.state.peerId;
        props.close(() => {
            appImManager.setInnerPeer({ peerId });
        });
    };
    const diffToActive = createMemo(() => {
        return props.index() - props.peers.indexOf(stories.peer);
    });
    const fromLeft = createMemo((prev) => {
        return sliding() ? prev : diffToActive() < 0;
    });
    const fromRight = createMemo((prev) => {
        return sliding() ? prev : diffToActive() > 0;
    });
    const [fadeIn, setFadeIn] = createSignal(false);
    const shouldShow = createMemo(( /* prev */) => {
        const diff = Math.abs(diffToActive());
        let shouldBeVisible;
        if ( /* props.isFull() &&  */!stories.hasViewer) {
            shouldBeVisible = diff === 0;
            if (!props.isFull() && diff <= STORIES_PRESERVE) {
                shouldAddTranslateX = false;
            }
        }
        else {
            shouldBeVisible = diff <= STORIES_PRESERVE;
        }
        // if(!shouldBeVisible && prev) {
        //   return sliding();
        // }
        return shouldBeVisible;
    });
    createEffect((prev) => {
        if (!shouldShow()) {
            // if(prev) {
            setFadeIn(true);
            // }
            return true;
        }
        else if (prev) {
            setFadeIn(true);
            doubleRaf().then(() => {
                setFadeIn(false);
            });
            return true;
        }
    });
    let div, storyDiv, headerDiv;
    const ret = (<div ref={div} class={styles.ViewerStoryContainer} classList={Object.assign(Object.assign({}, (props.isFull() ? {
            [styles.fromLeft]: fromLeft(),
            [styles.current]: isActive(),
            [styles.fromRight]: fromRight()
        } : {
            [styles.small]: !isActive()
        })), { [styles.hold]: stories.hideInterface && isActive(), [styles.focused]: focused(), [styles.fadeIn]: fadeIn() })} style={!props.isFull() && {
            '--translateX': calculateTranslateX()
        }} onClick={(e) => {
            if (!isActive()) {
                actions.set({ peer: props.state, index: props.state.index });
            }
            else if (findUpClassName(e.target, styles.ViewerStoryRepost) ||
                findUpClassName(e.target, styles.ViewerStoryHeaderRepost)) {
                const story = currentStory();
                const repostInfo = getStoryRepostInfo(story);
                if (!repostInfo) {
                    toastNew({
                        langPackKey: 'HidAccount'
                    });
                    return;
                }
                const { fwdFrom, mediaAreaChannelPost } = repostInfo;
                if ((fwdFrom === null || fwdFrom === void 0 ? void 0 : fwdFrom.from) || mediaAreaChannelPost) {
                    e.stopPropagation();
                    props.close(() => {
                        const peerId = fwdFrom ? getPeerId(fwdFrom.from) : mediaAreaChannelPost.channel_id.toPeerId(true);
                        if ((fwdFrom === null || fwdFrom === void 0 ? void 0 : fwdFrom.story_id) && !findUpClassName(e.target, styles.ViewerStoryHeaderRepost)) {
                            createStoriesViewerWithPeer({
                                peerId,
                                id: fwdFrom.story_id
                            });
                        }
                        else {
                            appImManager.setInnerPeer({
                                peerId,
                                lastMsgId: mediaAreaChannelPost === null || mediaAreaChannelPost === void 0 ? void 0 : mediaAreaChannelPost.msg_id
                            });
                        }
                    });
                }
            }
            else if (captionScrollable.scrollTop &&
                !findUpAsChild(e.target, captionText) &&
                !findUpClassName(e.target, styles.ViewerStoryHeader)) {
                scrollPath(-captionScrollable.scrollTop);
            }
            else if (!stories.paused &&
                !stories.hideInterface &&
                !findUpAsChild(e.target, captionText) &&
                !findUpClassName(e.target, styles.ViewerStoryHeader) &&
                !findUpClassName(e.target, 'stories-input') &&
                !findUpClassName(e.target, styles.ViewerStoryReactions) &&
                findUpClassName(e.target, styles.ViewerStory)) {
                const rect = div.getBoundingClientRect();
                const next = e.clientX > (rect.left + rect.width / 3);
                actions.goToNearestStorySafe(next);
            }
        }} onTransitionStart={onTransitionStart} onTransitionEnd={onTransitionEnd}>
      <div ref={storyDiv} class={classNames(styles.ViewerStory, loading() && isActive() && 'shimmer')}>
        <div class={styles.ViewerStoryContent}>
          {contentItem}
        </div>
        <div class={styles.hideOnSmall}>
          <div class={classNames(styles.ViewerStoryShadow, caption() && styles.hasCaption)}></div>
          <div class={styles.ViewerStorySlides}>
            {slides}
          </div>
          <div ref={headerDiv} class={classNames(styles.ViewerStoryHeader, 'night')}>
            <div class={styles.ViewerStoryHeaderLeft} onClick={onProfileClick}>
              {avatar.element}
              <div class={styles.ViewerStoryHeaderInfo}>
                <div class={styles.ViewerStoryHeaderRow}>
                  {peerTitleElement}
                  {props.splitByDays && (<span class={styles.ViewerStoryHeaderSecondary}>
                      {`${JOINER}${props.state.index + 1}/${props.state.stories.length}`}
                    </span>)}
                </div>
                <div class={classNames(
        // styles.ViewerStoryHeaderRow,
        repost() ? styles.hasRepost : styles.ViewerStoryHeaderSecondary, styles.ViewerStoryHeaderTime)}>
                  {getDateText()}
                </div>
              </div>
            </div>
            <div class={styles.ViewerStoryHeaderRight}>
              {privacyType() && privacyIcon}
              <ButtonIconTsx icon={stories.paused && !stories.playAfterGesture ? 'play' : 'pause'} onClick={() => actions.toggle()}/>
              {videoDuration() && muteButton}
              {/* <ButtonIconTsx icon={'more'} /> */}
              {btnMenu}
              {props.isFull() && (<ButtonIconTsx icon={'close'} onClick={() => props.close()}/>)}
            </div>
          </div>
          {(caption() || repost()) && captionContainer}
          {mediaAreas() && (<div class={styles.ViewerStoryMediaAreas} style={captionOpacity() && { 'opacity': 1 - captionOpacity() * 0.5, 'z-index': 0 }}>
              {mediaAreas()}
            </div>)}
          {(_d = reactionsMenu()) === null || _d === void 0 ? void 0 : _d.widthContainer}
        </div>
        {!props.isFull() && (<div class={styles.ViewerStoryInfo}>
            {avatarInfo.node}
            {peerTitleInfoElement}
          </div>)}
      </div>
      {storyInput || footer}
      {/* <MessageInputField /> */}
    </div>);
    const muteTooltipOptions = {
        container: headerDiv,
        element: muteButtonButton,
        vertical: 'bottom',
        paddingX: 13
    };
    return (<Show when={shouldShow()}>
      {ret}
    </Show>);
};
export default function StoriesViewer(props) {
    const [stories, actions] = useStories();
    const [show, setShow] = createSignal(false);
    const isFull = createMemo(() => {
        return windowSize.height > windowSize.width ||
            windowSize.width < (stories.width + 135 + 8 * 2) ||
            stories.width === windowSize.width;
    });
    const wasShown = createMemo((shown) => shown || show());
    // * fix `ended` property
    actions.viewerReady(false);
    const CANCELABLE_KEYS = new Set([
        'ArrowRight',
        'ArrowLeft',
        'ArrowDown',
        'Space'
    ]);
    const onKeyDown = (e) => {
        if (isTargetAnInput(getAppWindow().document.activeElement)) {
            throttledKeyDown.clear();
            return;
        }
        const activeStoryContainer = getActiveStoryContainer();
        if (animating || !!activeStoryContainer.querySelector('.is-recording')) {
            throttledKeyDown.clear();
            cancelEvent(e);
            return;
        }
        if (CANCELABLE_KEYS.has(e.key) || CANCELABLE_KEYS.has(e.code)) {
            cancelEvent(e);
        }
        else {
            const input = activeStoryContainer.querySelector('.input-message-input');
            if (input &&
                !IS_TOUCH_SUPPORTED &&
                input.isContentEditable &&
                overlayCounter.overlaysActive === overlaysActive) {
                focusInput(input, e);
            }
        }
        if (e.key === 'ArrowDown') {
            throttledKeyDown.clear();
            close();
            return;
        }
        throttledKeyDown(e);
    };
    const throttledKeyDown = throttle((e) => {
        if (e.key === 'ArrowRight') {
            actions.goToNearestStorySafe(true);
        }
        else if (e.key === 'ArrowLeft') {
            actions.goToNearestStorySafe(false);
        }
        else if (e.code === 'Space') {
            actions.toggle();
        }
    }, 200, true);
    // Follow the active window so the stories keyboard handler keeps firing when the overlay
    // moves into a Document PiP window.
    let disposeKeyDownListener;
    emoticonsDropdown.getElement().classList.add('night');
    emoticonsDropdown.setTextColor('white');
    onCleanup(() => {
        disposeKeyDownListener === null || disposeKeyDownListener === void 0 ? void 0 : disposeKeyDownListener();
        toggleOverlay(false);
        swipeHandler.removeListeners();
        appNavigationController.removeItem(navigationItem);
        emoticonsDropdown.getElement().classList.remove('night');
        emoticonsDropdown.setTextColor();
        emoticonsDropdown.chatInput = undefined;
    });
    const close = (callback) => {
        callback && runWithOwner(owner, () => {
            onCleanup(() => {
                callback();
            });
        });
        actions.viewerReady(false);
        if (dispose) {
            deferred = deferredPromise();
            dispatchHeavyAnimationEvent(deferred, 1000);
            dispose();
            dispose = undefined;
        }
        actions.pause();
        throttledKeyDown.clear();
        setShow(false);
        div.removeEventListener('click', onDivClick, { capture: true });
    };
    let div, backgroundDiv, closeButton;
    let dispose; // * dispose listeners on close to avoid effects during animation
    const ret = createRoot((_dispose) => {
        dispose = _dispose;
        createEffect(() => {
            if (stories.ended) {
                close();
            }
        });
        const storiesReadiness = new Set();
        const storiesShouldBeReady = new Set();
        const perf = performance.now();
        let wasReady = false;
        const openOnReady = () => {
            clearTimeout(timeout);
            wasReady = true;
            runWithOwner(owner, () => {
                onMount(() => {
                    open();
                });
            });
        };
        const timeout = setTimeout(() => {
            console.error('stories timeout');
            stories.peers
                .filter((peer) => storiesShouldBeReady.has(peer.peerId) && !storiesReadiness.has(peer.peerId))
                .forEach((peer) => {
                console.error('stories not ready', peer);
            });
            openOnReady();
        }, 250);
        const createStories = (peer, index) => {
            const onReady = () => {
                storiesReadiness.add(peer.peerId);
                if (wasReady) {
                    return;
                }
                // console.log('stories ready', peer.peerId, storiesReadiness.size, performance.now() - perf);
                if (storiesReadiness.size === storiesShouldBeReady.size) {
                    openOnReady();
                }
            };
            storiesShouldBeReady.add(peer.peerId);
            const transitionSignal = createSignal(false);
            const ret = (<Stories state={peer} index={index} splitByDays={props.splitByDays} pinned={props.pinned} onReady={onReady} close={close} peers={itemsToRender()} isFull={isFull} transitionSignal={transitionSignal}/>);
            const ref = resolveFirst(() => ret);
            createEffect(() => {
                const element = ref();
                if (!element) {
                    return;
                }
                transitions.set(element, transitionSignal[0]);
                onCleanup(() => {
                    transitions.delete(element);
                });
            });
            return ret;
        };
        const preserve = STORIES_PRESERVE + STORIES_PRESERVE_HIDDEN;
        const getItemsToRender = (index) => stories.peers.slice(Math.max(index - preserve, 0), Math.min(index + preserve + 1, stories.peers.length));
        const itemsToRender = createMemo(() => getItemsToRender(stories.index));
        const btnClose = <ButtonIconTsx ref={closeButton} icon={'close'} class={styles.ViewerClose} onClick={() => close()}/>;
        const transitions = new WeakMap();
        return (<div ref={div} class={classNames(styles.Viewer, !show() && styles.isInvisible, isFull() && styles.isFull, stories.hasViewer && styles.isReady)} onClick={(e) => {
                if (animating) {
                    cancelEvent(e);
                    return;
                }
                if (e.target === div) {
                    close();
                }
            }} style={{
                '--stories-width': stories.width + 'px',
                '--stories-height': stories.height + 'px'
            }}>
        <div ref={backgroundDiv} class={styles.ViewerBackground}/>
        {!isFull() && btnClose}
        {/* <For each={stories.peers}>{createStories}</For> */}
        <TransitionGroup noWait={() => isFull() /*  || !stories.hasViewer */} transitions={transitions}>
          <For each={itemsToRender()}>{createStories}</For>
        </TransitionGroup>
      </div>);
    });
    let pauseTimeout;
    const swipeHandler = new SwipeHandler({
        element: div,
        onSwipe: (xDiff, yDiff, e) => {
            if (!(e instanceof TouchEvent)) {
                return;
            }
            const jumpOn = Math.min(125, windowSize.width / 3);
            const closeOn = Math.min(125, windowSize.height * 0.2);
            if (yDiff > closeOn) {
                close();
                return true;
            }
            if (Math.abs(xDiff) < jumpOn) {
                return false;
            }
            const peerIndex = stories.peers.indexOf(stories.peer);
            const neighbourIndex = peerIndex + (xDiff < 0 ? 1 : -1);
            const neighbour = stories.peers[neighbourIndex];
            if (!neighbour) {
                close();
            }
            else {
                actions.set({ peer: neighbour });
            }
            return true;
        },
        verifyTouchTarget: (e) => {
            return !findUpClassName(e.target, 'btn-icon') &&
                !findUpClassName(e.target, 'btn-corner') &&
                !findUpClassName(e.target, styles.ViewerStoryRepost) &&
                !findUpClassName(e.target, styles.ViewerStoryMediaArea) &&
                !findUpClassName(e.target, styles.ViewerStoryPrivacy) &&
                !findUpClassName(e.target, styles.ViewerStoryCaptionText) &&
                !findUpClassName(e.target, styles.ViewerStoryReactions) &&
                !!findUpClassName(e.target, styles.ViewerStory) &&
                !findUpClassName(e.target, styles.small) &&
                !findUpClassName(e.target, styles.focused);
        },
        onStart: () => {
            // if(stories.paused && !stories.hideInterface) {
            //   return;
            // }
            pauseTimeout = window.setTimeout(() => {
                actions.pause(true);
            }, 200);
        },
        onReset: (e) => {
            window.clearTimeout(pauseTimeout);
            if (!e ||
                !stories.paused ||
                findUpClassName(e.target, 'btn-icon') ||
                findUpClassName(e.target, styles.ViewerStoryPrivacy) ||
                findUpClassName(e.target, 'btn-corner') ||
                findUpClassName(e.target, styles.ViewerStoryReactions)) {
                return;
            }
            const story = findUpClassName(e.target, styles.ViewerStory);
            const caption = story === null || story === void 0 ? void 0 : story.querySelector('.' + styles.ViewerStoryCaption);
            if (caption === null || caption === void 0 ? void 0 : caption.scrollTop) {
                return;
            }
            if (story && stories.hideInterface) {
                getAppWindow().document.addEventListener('click', cancelEvent, { capture: true, once: true });
            }
            const playStories = stories.playAfterGesture || !stories.hideInterface;
            actions.toggleInterface(false);
            if (playStories) {
                actions.play();
            }
        }
    });
    let avatarFrom;
    const open = () => {
        var _a;
        const target = (_a = props.target) === null || _a === void 0 ? void 0 : _a.call(props);
        if (!target || !target.classList.contains('avatar')) {
            setShow(true);
            return;
        }
        avatarFrom = AvatarNew({
            size: STORY_HEADER_AVATAR_SIZE,
            isDialog: false,
            useCache: false
        });
        avatarFrom.node.style.cssText = `position: absolute; visibility: hidden; z-index: 1000; transform-origin: top left;`;
        getOverlayRoot().append(avatarFrom.node);
        if (!untrack(() => show())) {
            createEffect(() => {
                if (avatarFrom.ready()) {
                    setShow(true);
                }
            });
        }
        createEffect(() => {
            var _a;
            const peerId = (_a = stories.peer) === null || _a === void 0 ? void 0 : _a.peerId;
            if (!peerId || !avatarFrom) {
                return;
            }
            untrack(() => {
                avatarFrom.render({ peerId });
            });
        });
        onCleanup(() => {
            if (!avatarFrom) {
                return;
            }
            avatarFrom.node.remove();
        });
    };
    const onDivClick = (e) => {
        if (animating) {
            cancelEvent(e);
        }
        const story = findUpClassName(e.target, styles.ViewerStory);
        const caption = story === null || story === void 0 ? void 0 : story.querySelector('.' + styles.ViewerStoryCaptionText);
        const callback = caption && onMediaCaptionClick(caption, e);
        if (!callback) {
            return;
        }
        close(callback);
        return false;
    };
    div.addEventListener('click', onDivClick, { capture: true });
    const owner = getOwner();
    const navigationItem = {
        type: 'stories',
        onPop: () => {
            if (animating) {
                return false;
            }
            close();
        }
    };
    appNavigationController.pushItem(navigationItem);
    const getActiveStoryContainer = (el = div) => {
        return el.querySelector(`.${styles.ViewerStoryContainer}:not(.${styles.small})`);
    };
    const animate = (el, forwards, done) => {
        const container = getActiveStoryContainer(el);
        if (!liteMode.isAvailable('animations') || !container) {
            done();
            return;
        }
        const containers = Array.from(el.querySelectorAll(`.${styles.ViewerStoryContainer}`));
        let needAvatarOpacity;
        const target = untrack(() => {
            var _a;
            const target = (_a = props.target) === null || _a === void 0 ? void 0 : _a.call(props);
            if (!target) {
                return;
            }
            const overflowElement = findUpClassName(target, 'scrollable');
            if (!overflowElement) {
                return target;
            }
            const visibleRect = getVisibleRect(target, overflowElement);
            if (!visibleRect) {
                if (avatarFrom) {
                    avatarFrom.node.remove();
                    avatarFrom = undefined;
                }
                return;
            }
            if (avatarFrom && (visibleRect.overflow.horizontal || visibleRect.overflow.vertical)) {
                needAvatarOpacity = true;
            }
            return target;
        });
        const rectFrom = target && (target.querySelector('.avatar') || target).getBoundingClientRect();
        const rectTo = container.getBoundingClientRect();
        const borderRadius = avatarFrom ? '50%' : window.getComputedStyle(container).borderRadius;
        // ! manually reverse the keyframes because Safari treats `direction: reverse` with lags
        const makeKeyframes = (keyframes) => {
            if (!forwards) {
                keyframes.reverse();
            }
            return keyframes;
        };
        const options = {
            duration: 250,
            easing: 'cubic-bezier(0.4, 0.0, 0.6, 1)'
            // direction: forwards ? 'normal' : 'reverse'
        };
        // * animate avatar movement
        let avatarAnimation, avatar;
        if (avatarFrom) {
            avatar = container.querySelector(`.${styles.ViewerStoryHeaderAvatar}`);
            avatar.style.visibility = 'hidden';
            // const rectFrom = props.target.querySelector('.avatar').getBoundingClientRect();
            const rectTo = avatar.getBoundingClientRect();
            avatarFrom.node.style.top = `${rectFrom.top}px`;
            avatarFrom.node.style.left = `${rectFrom.left}px`;
            avatarFrom.node.style.visibility = '';
            if (!avatarFrom.node.parentElement) {
                getOverlayRoot().append(avatarFrom.node);
            }
            const translateX = rectTo.left - rectFrom.left;
            const translateY = rectTo.top - rectFrom.top;
            const keyframes = makeKeyframes([{
                    transform: `translate(0, 0) scale(${rectFrom.width / STORY_HEADER_AVATAR_SIZE})`
                }, {
                    transform: `translate(${translateX}px, ${translateY}px) scale(1)`
                }]);
            if (needAvatarOpacity) {
                keyframes[0].opacity = 0;
                keyframes[1].opacity = 1;
            }
            avatarAnimation = avatarFrom.node.animate(keyframes, options);
        }
        const setOverflow = (overflow) => {
            // container.style.overflow = overflow ? 'visible' : '';
        };
        if (!forwards) {
            setOverflow(false);
        }
        // * animate main container
        const translateX = rectFrom && rectFrom.left - (windowSize.width / 2) + rectFrom.width / 2;
        const translateY = rectFrom && rectFrom.top - (windowSize.height / 2) + rectFrom.height / 2;
        const containerAnimation = rectFrom && container.animate(makeKeyframes([{
                borderRadius,
                transform: `translate3d(${translateX}px, ${translateY}px, 0) scale3d(${rectFrom.width / rectTo.width}, ${rectFrom.height / rectTo.height}, 1)`,
                opacity: 0
            }, {
                opacity: 1,
                offset: 0.3
            }, {
                borderRadius: '0%',
                transform: `translate3d(0, 0, 0) scale3d(1, 1, 1)`
            }]), options);
        // * animate simple opacity
        const opacityAnimations = (containerAnimation ?
            [backgroundDiv, !isFull() && closeButton].filter(Boolean) :
            [container, el]).map((element) => {
            return element.animate(makeKeyframes([{ opacity: 0 }, { opacity: 1 }]), options);
        });
        // * animate small containers
        const activeIndex = containers.indexOf(container);
        containers.splice(activeIndex, 1);
        const before = containers.slice(0, activeIndex);
        const after = containers.slice(activeIndex);
        const animateSmallContainers = (containers, next) => {
            if (!rectFrom) {
                return containers.map((container) => {
                    return container.animate(makeKeyframes([{ opacity: 0 }, { opacity: 1 }]), options);
                });
            }
            return containers.map((container, idx, arr) => {
                const offsetX = (next ? idx + 1 : (arr.length - idx)) * 60 * (next ? -1 : 1);
                return container.animate(makeKeyframes([{
                        transform: `translate3d(calc(var(--translateX) + ${offsetX}px), 0, 0) scale3d(${STORY_SCALE_SMALL / 2}, ${STORY_SCALE_SMALL / 2}, 1)`,
                        opacity: 0.001 // fix lag with fractal opacity so element should be prepared for animation
                    }, {
                        opacity: 0.001,
                        offset: 0.5
                    }, {
                        transform: `translate3d(var(--translateX), 0, 0) scale3d(${STORY_SCALE_SMALL}, ${STORY_SCALE_SMALL}, 1)`,
                        opacity: 1
                    }]), options);
            });
        };
        const animations = [
            ...opacityAnimations,
            containerAnimation,
            avatarAnimation,
            ...animateSmallContainers(before, false),
            ...animateSmallContainers(after, true)
        ];
        const promises = animations.map((animation) => animation === null || animation === void 0 ? void 0 : animation.finished);
        return Promise.all(promises).then(() => {
            if (avatarFrom) {
                avatarFrom.node.remove();
                avatar.style.visibility = '';
            }
            if (forwards) {
                setOverflow(true);
            }
            done();
        });
    };
    let overlaysActive;
    const toggleOverlay = (active) => {
        actions.toggleSorting('viewer', active);
        overlayCounter.isDarkOverlayActive = active;
        animationIntersector.checkAnimations2(active);
        if (active) {
            overlaysActive = overlayCounter.overlaysActive;
        }
    };
    const listenerSetter = createListenerSetter();
    let wasPlayingBeforeIdle;
    listenerSetter.add(idleController)('change', (idle) => {
        if (idle) {
            wasPlayingBeforeIdle = !stories.paused;
            actions.pause();
            x.open();
            return;
        }
        const onMouseDown = () => {
            clearTimeout(timeout);
        };
        document.body.addEventListener('mousedown', onMouseDown, { once: true });
        const timeout = setTimeout(() => {
            document.body.removeEventListener('mousedown', onMouseDown);
            x.close();
        }, 100);
        if (wasPlayingBeforeIdle) {
            actions.play();
        }
    });
    let wasPlayingBeforeOverlay;
    listenerSetter.add(overlayCounter)('change', () => {
        const active = overlayCounter.overlaysActive;
        if (active > overlaysActive) {
            wasPlayingBeforeOverlay = !stories.paused;
            actions.pause();
        }
        else if (active === overlaysActive && wasPlayingBeforeOverlay) {
            actions.play();
        }
    });
    let deferred = deferredPromise();
    let animating = true;
    return (<Show when={wasShown()} fallback={ret}>
      <Transition onEnter={(el, done) => {
            dispatchHeavyAnimationEvent(deferred, 1000);
            disposeKeyDownListener = bindActiveWindowListener((w) => w.document.body, 'keydown', onKeyDown);
            toggleOverlay(true);
            animate(el, true, done);
        }} onAfterEnter={() => {
            animating = false;
            actions.viewerReady(true);
            deferred.resolve();
            // play();
        }} onExit={(el, done) => {
            animating = true;
            actions.viewerReady(false);
            animate(el, false, done);
        }} onAfterExit={() => {
            var _a;
            animating = false;
            (_a = props.onExit) === null || _a === void 0 ? void 0 : _a.call(props);
            stop();
            deferred.resolve();
        }} appear>
        {show() && ret}
      </Transition>
    </Show>);
}
export const createStoriesViewerWithProvider = (viewerProps, providerProps) => {
    return createRoot((dispose) => {
        const savedOnExit = viewerProps.onExit;
        viewerProps.onExit = () => {
            dispose();
            savedOnExit === null || savedOnExit === void 0 ? void 0 : savedOnExit();
        };
        return (<StoriesProvider {...providerProps}>
        {createStoriesViewer(viewerProps)}
      </StoriesProvider>);
    });
};
export const createStoriesViewer = (props) => {
    if (props.peers && !props.onExit) {
        return createRoot((dispose) => {
            props.onExit = () => dispose();
            return (<StoriesProvider peers={props.peers} index={props.index}>
          {createStoriesViewer(props)}
        </StoriesProvider>);
        });
    }
    return (<Portal mount={document.getElementById('stories-viewer')}>
      <StoriesViewer {...props}/>
    </Portal>);
};
export const createStoriesViewerWithStory = (props) => {
    const [, rest] = splitProps(props, ['peerId', 'storyItem']);
    return createStoriesViewer(Object.assign(Object.assign({}, rest), { peers: [{
                peerId: props.peerId,
                stories: [props.storyItem],
                index: 0,
                count: 1
            }], index: 0 }));
};
export const createStoriesViewerWithPeer = (props) => __awaiter(void 0, void 0, void 0, function* () {
    const [, rest] = splitProps(props, ['peerId', 'id']);
    const peerStories = yield rootScope.managers.appStoriesManager.getPeerStories(props.peerId);
    const storyIndex = props.id ? peerStories.stories.findIndex((story) => story.id === props.id) : undefined;
    if (props.id) {
        const storyItem = yield rootScope.managers.appStoriesManager.getStoryById(props.peerId, props.id);
        if (!storyItem) {
            toastNew({ langPackKey: 'Story.ExpiredToast' });
            return;
        }
        // if(storyItem) { // own story can be missed in PeerStories
        //   return createStoriesViewerWithPeer(props);
        // }
        createStoriesViewerWithStory(Object.assign(Object.assign({}, rest), { peerId: props.peerId, storyItem, singleStory: true }));
        return;
    }
    createStoriesViewer(Object.assign(Object.assign({}, rest), { peers: [{
                peerId: props.peerId,
                stories: peerStories.stories,
                maxReadId: peerStories.max_read_id,
                index: storyIndex,
                count: peerStories.stories.length
            }], index: 0 }));
});
// export const openStories = (target?: Parameters<typeof StoriesViewer>[0]['target'], onExit?: () => void) => {
//   const dispose = render(
//     () => (
//       <StoriesProvider stories={[]}>
//         <StoriesViewer onExit={() => {dispose(); onExit?.();}} target={target} />
//       </StoriesProvider>
//     ),
//     document.getElementById('stories-viewer')
//   );
// };
