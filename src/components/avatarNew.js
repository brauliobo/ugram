import {getMiddleware} from '@helpers/middleware';
import deferredPromise from '@helpers/cancellablePromise';
import rootScope from '@lib/rootScope';
import {readSwrThenFetch} from '@helpers/fromLocalThenFetch';
import {peerStoriesSegmentsStore} from '@stores/uiQueries';
import {NULL_PEER_ID, REPLIES_PEER_ID, HIDDEN_PEER_ID} from '@appManagers/constants';
import apiManagerProxy from '@lib/apiManagerProxy';
import getPeerPhoto from '@appManagers/utils/peers/getPeerPhoto';
import {getPeerAvatarColorByPeer} from '@appManagers/utils/peers/getPeerColorById';
import getPeerInitials from '@components/wrappers/getPeerInitials';
import wrapAbbreviation from '@lib/richTextProcessor/wrapAbbreviation';
import documentFragmentToNodes from '@helpers/dom/documentFragmentToNodes';
import getPreviewURLFromBytes from '@helpers/bytes/getPreviewURLFromBytes';
import {forgetLoadedURL} from '@helpers/dom/loadedUrlCache';
import {renderImageFromUrlPromise} from '@helpers/dom/renderImageFromUrl';
import classNames from '@helpers/string/classNames';
import Icon from '@components/icon';
import currencyStarIcon from '@components/currencyStarIcon';
import findUpClassName from '@helpers/dom/findUpClassName';
import DashedCircle from '@helpers/canvas/dashedCircle';
import customProperties from '@helpers/dom/customProperties';
import wrapPhoto from '@components/wrappers/photo';
import {createAutoDeleteIcon} from '@components/autoDeleteIcon';
import {createSessionAvatarController} from '@components/vueTabs/sessionAvatarController';
import {appendContent} from '@components/sharedMedia/dom';

const FADE_IN_DURATION = 200;

function resolveMiddleware(value) {
  if(typeof value === 'function' && value.create) return {middleware: value, owned: undefined};
  if(value?.get) return {middleware: value.get(), owned: undefined};
  const owned = getMiddleware();
  return {middleware: owned.get(), owned};
}

function setPropsOnElement(element, props) {
  Object.entries(props || {}).forEach(([name, value]) => {
    if(value === undefined || value === null) return;
    if(name === 'class') {
      element.classList.add(...String(value).split(' ').filter(Boolean));
      return;
    }
    if(name.startsWith('on') && typeof value === 'function') {
      element.addEventListener(name.slice(2).toLowerCase(), value);
      return;
    }
    if(name in element && typeof value !== 'object') {
      try {
        element[name] = value;
        return;
      } catch{}
    }
    element.setAttribute(name, String(value));
  });
}

function calculateSegmentsDimensions(size) {
  const willBeSize = Math.round(size * (1 - 6 / 54));
  return {
    size,
    willBeSize,
    totalSvgSize: size * (1 + 2 / 54),
    multiplier: size / 54,
    strokeWidth: 2 * size / 54
  };
}

function storyGradient(context, size, close) {
  const gradient = close
    ? context.createLinearGradient(size / 2, 0, size / 2, size)
    : context.createLinearGradient(size * .9156, size * -.0569, size * .1342, size * 1.0237);
  gradient.addColorStop(0, customProperties.getProperty(close ? 'avatar-color-story-close-from' : 'avatar-color-story-unread-from'));
  gradient.addColorStop(1, customProperties.getProperty(close ? 'avatar-color-story-close-to' : 'avatar-color-story-unread-to'));
  return gradient;
}

export function StoriesSegments(props = {}) {
  const size = props.size || 54;
  const dimensions = calculateSegmentsDimensions(size);
  const dashedCircle = new DashedCircle();
  if(!dashedCircle.prepare || !dashedCircle.canvas) {
    let segments;
    return {
      setStoriesSegments(next) {
        segments = next;
        props.onStatus?.(!!segments?.length);
      },
      storyDimensions: () => segments?.length ? dimensions : undefined,
      storiesCircle: () => undefined
    };
  }
  dashedCircle.prepare({
    radius: dimensions.size / 2,
    gap: 4 * dimensions.multiplier,
    width: dimensions.totalSvgSize,
    height: dimensions.totalSvgSize
  });
  const canvas = dashedCircle.canvas;
  canvas.classList.add('avatar-stories-svg');
  canvas.style.setProperty('--offset', `${(dimensions.totalSvgSize - dimensions.size) / -2}px`);
  const container = document.createElement('div');
  container.className = 'avatar-stories-container';
  let segments;
  let simple;

  const getStatus = () => {
    const firstClose = segments?.find((segment) => segment.type === 'close');
    return (firstClose || segments?.find((segment) => segment.type === 'unread') || segments?.[0])?.type;
  };

  const render = () => {
    if(!segments?.length) {
      container.replaceChildren();
      simple = undefined;
      props.onStatus?.(false);
      return;
    }
    const firstClose = segments.find((segment) => segment.type === 'close');
    const unreadAsClose = !!firstClose;
    let unreadGradient;
    let closeGradient;
    const sections = segments.map((segment) => ({
      color: segment.type === 'read'
        ? props.colors?.read || customProperties.getProperty('avatar-color-story-read')
        : segment.type === 'close' || unreadAsClose
          ? (closeGradient || (closeGradient = storyGradient(dashedCircle.context, dimensions.size, true)))
          : (unreadGradient || (unreadGradient = storyGradient(dashedCircle.context, dimensions.size, false))),
      length: segment.length,
      lineWidth: segment.type === 'read' ? dimensions.strokeWidth / 2 : dimensions.strokeWidth
    }));
    const totalLength = sections.reduce((sum, section) => sum + section.length, 0);
    const normalized = totalLength > 30
      ? sections.map((section) => ({...section, length: Math.floor(section.length / totalLength * 30)})).filter((section) => section.length > 0)
      : sections;
    dashedCircle.render(normalized);
    container.replaceChildren(canvas);
    if(props.isStoryFolded !== undefined || props.simple) {
      simple = document.createElement('div');
      simple.className = classNames('avatar-stories-simple', `is-${getStatus()}`);
      container.append(simple);
      if(props.simple) container.replaceChildren(simple);
    }
    props.onStatus?.(true);
  };

  return {
    setStoriesSegments(next) {
      segments = next;
      render();
    },
    storyDimensions: () => segments?.length ? dimensions : undefined,
    storiesCircle: () => segments?.length ? container : undefined
  };
}

export function findUpAvatar(target) {
  let avatar = findUpClassName(target, 'avatar');
  if(avatar) avatar = findUpClassName(avatar, 'has-stories') || avatar;
  return avatar;
}

export function wrapPhotoToAvatar(avatarElem, photo, boxSize = 100, photoSize) {
  const middleware = avatarElem.getMiddleware();
  const cacheContext = apiManagerProxy.getCacheContext?.(photo, photoSize?.type);
  return wrapPhoto({
    container: avatarElem.node,
    message: null,
    photo,
    boxHeight: boxSize,
    boxWidth: boxSize,
    withoutPreloader: true,
    size: photoSize,
    noFadeIn: !!cacheContext?.downloaded,
    middleware
  }).then((result) => {
    avatarElem.node.classList.replace('media-container', 'avatar-relative');
    avatarElem.node.style.width = avatarElem.node.style.height = '';
    [result.images.thumb, result.images.full].forEach((image) => {
      if(!image) return;
      image.classList.replace('media-photo', 'avatar-photo');
      image.classList.add('identity-circle__fill');
    });
    result.images.thumb?.classList.add('avatar-photo-thumbnail');
    return result.loadPromises.thumb;
  });
}

function getPeerForAvatar(props) {
  return props.peer || apiManagerProxy.getPeer(props.peerId);
}

function getInitialsForAvatar(props, snapshot) {
  if(props.peerTitle !== undefined) return documentFragmentToNodes(wrapAbbreviation(props.peerTitle));
  if(snapshot.initials) return [snapshot.initials];
  const peer = getPeerForAvatar(props);
  return peer ? documentFragmentToNodes(getPeerInitials(peer)) : [];
}

export function AvatarNew(inputProps = {}) {
  const props = {...inputProps};
  const size = props.size || 54;
  const middlewareResult = resolveMiddleware(props.wrapOptions?.middleware || props.middleware);
  const middleware = middlewareResult.middleware;
  const element = document.createElement('div');
  element.className = classNames('avatar', 'avatar-like', 'identity-circle', `avatar-${size}`, 'avatar-gradient', props.class);
  element.style.setProperty('--size', `${size}px`);
  element.style.setProperty('--multiplier', String(54 / size));
  setPropsOnElement(element, props.props);
  element.dataset.peerId = props.peerId === undefined ? '' : String(props.peerId);
  if(props.threadId !== undefined) element.dataset.threadId = String(props.threadId);
  if(props.storyId !== undefined) element.dataset.storyId = String(props.storyId);

  const readyPromise = deferredPromise();
  const readyThumbPromise = deferredPromise();
  const stories = StoriesSegments({size, colors: props.storyColors, isStoryFolded: props.isStoryFolded, onStatus: props.onStoriesStatus});
  let snapshot = {color: undefined, icon: undefined, forum: false, monoforum: false, subscribed: false, imageUrl: undefined, imageError: false, loading: true, error: undefined, videoUrl: undefined, videoStartTs: 0, hasPhoto: false, initials: ''};
  let disposed = false;
  let readyState = false;
  let activeImageToken = 0;
  let strippedThumbToken = 0;
  let strippedThumb;
  let renderedImageUrl;
  let renderedImageEl;
  let renderedImageLoaded = false;
  let manualIcon;
  let manualColor;
  let manualState = {};
  let topicIcon;
  let controller;
  const ownedMiddleware = middlewareResult.owned;
  const listeners = [];

  const resolveReady = () => {
    if(readyState) return;
    readyState = true;
    readyPromise.resolve();
    readyThumbPromise.resolve();
  };

  const resetRenderedImage = () => {
    renderedImageUrl = undefined;
    renderedImageEl = undefined;
    renderedImageLoaded = false;
  };

  const renderMedia = (url, token) => {
    if(!url || token !== activeImageToken || disposed) return;
    if(renderedImageEl && renderedImageUrl === url) {
      if(strippedThumb && !renderedImageLoaded) {
        element.append(strippedThumb);
      }
      element.append(renderedImageEl);
      if(renderedImageLoaded) {
        resolveReady();
      }
      return;
    }
    const image = document.createElement('img');
    image.className = classNames('avatar-photo', 'identity-circle__fill', !props.noFadeIn && 'fade-in');
    image.alt = '';
    renderedImageUrl = url;
    renderedImageEl = image;
    renderedImageLoaded = false;
    if(strippedThumb) {
      element.append(strippedThumb);
    }
    element.append(image);
    let reportedFailure = false;
    const handleImageFailure = () => {
      if(reportedFailure || token !== activeImageToken || disposed || renderedImageEl !== image) return;
      reportedFailure = true;
      forgetLoadedURL(url);
      resetRenderedImage();
      controller?.imageFailed(new Error('Avatar image failed to render'));
    };
    image.addEventListener('error', handleImageFailure, {once: true});
    Promise.resolve(renderImageFromUrlPromise(image, url, props.useCache, props.processImageOnLoad)).then((rendered) => {
      if(token !== activeImageToken || disposed || renderedImageEl !== image) return;
      if(!rendered) {
        handleImageFailure();
        return;
      }
      renderedImageLoaded = true;
      image.classList.remove('fade-in');
      strippedThumb?.remove();
      resolveReady();
    });
  };

  const loadStrippedThumb = () => {
    const peer = getPeerForAvatar(props);
    const photo = getPeerPhoto(peer);
    if(!photo?.stripped_thumb || strippedThumbToken === activeImageToken) return;
    const token = activeImageToken;
    strippedThumbToken = token;
    const image = document.createElement('img');
    image.className = 'avatar-photo avatar-photo-thumbnail identity-circle__fill';
    strippedThumb = image;
    Promise.resolve(renderImageFromUrlPromise(image, getPreviewURLFromBytes(photo.stripped_thumb), props.useCache, props.processImageOnLoad)).then((rendered) => {
      if(token !== activeImageToken || disposed) return;
      if(rendered) {
        if(!snapshot.imageUrl || snapshot.imageError || !renderedImageLoaded) {
          renderSnapshot();
        }
        if(!snapshot.imageUrl) resolveReady();
      }
    });
  };

  const renderSnapshot = () => {
    if(disposed) return;
    const color = manualColor || snapshot.color;
    const icon = manualIcon || snapshot.icon;
    const hasMedia = !!(snapshot.imageUrl && !snapshot.imageError) || !!strippedThumb || !!snapshot.videoUrl || !!topicIcon;
    const relative = hasMedia || !!manualState.abbreviature || !!snapshot.subscribed;
    element.dataset.color = color || '';
    element.classList.toggle('is-forum', !!(manualState.forum ?? snapshot.forum));
    element.classList.toggle('is-monoforum', !!(manualState.monoforum ?? snapshot.monoforum));
    element.classList.toggle('is-topic', !!topicIcon);
    element.classList.toggle('avatar-relative', relative);
    element.classList.toggle('has-avatar-media', hasMedia);
    element.replaceChildren();
    const target = element;
    if(icon) {
      resetRenderedImage();
      target.append(Icon(icon, 'avatar-icon', 'identity-circle__content', `avatar-icon-${icon}`));
    } else if(topicIcon) {
      resetRenderedImage();
      target.append(topicIcon);
    } else if(snapshot.imageUrl && !snapshot.imageError) {
      renderMedia(snapshot.imageUrl, activeImageToken);
    } else if(strippedThumb) {
      resetRenderedImage();
      target.append(strippedThumb);
    } else {
      resetRenderedImage();
      const abbreviation = document.createElement('span');
      abbreviation.className = 'avatar-abbreviation identity-circle__content';
      appendContent(abbreviation, manualState.abbreviature || getInitialsForAvatar(props, snapshot));
      target.append(abbreviation);
    }
    if(snapshot.videoUrl && !snapshot.imageError) {
      const video = document.createElement('video');
      video.className = 'avatar-photo avatar-video identity-circle__fill';
      video.src = snapshot.videoUrl;
      video.autoplay = true;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.addEventListener('error', () => {
        if(!disposed) controller?.videoFailed(new Error('Avatar video failed to play'));
      }, {once: true});
      if(snapshot.videoStartTs) video.addEventListener('loadedmetadata', () => { video.currentTime = snapshot.videoStartTs; });
      target.append(video);
    }
    if(snapshot.subscribed || manualState.isSubscribed) target.append(currencyStarIcon({class: 'avatar-star', stroke: true}));
    const period = props.autoDeletePeriod ?? manualState.autoDeletePeriod;
    if(period) {
      const timer = document.createElement('div');
      timer.className = 'avatar-auto-delete-timer';
      const background = document.createElement('div');
      background.className = 'avatar-auto-delete-timer__background avatar-auto-delete-timer__background--color';
      const iconElement = document.createElement('div');
      iconElement.className = 'avatar-auto-delete-timer__icon';
      iconElement.append(createAutoDeleteIcon(period));
      timer.append(background, iconElement);
      target.append(timer);
    }
    if(snapshot.loading && !snapshot.imageUrl && !icon && !topicIcon) loadStrippedThumb();
    if((!snapshot.loading && !snapshot.imageUrl) || snapshot.error || icon || topicIcon) resolveReady();
  };

  const updateController = (nextProps = props) => {
    if(controller) {
      void controller.update({
        peer: nextProps.peer,
        peerId: nextProps.peerId,
        size: nextProps.size || size,
        savedMessages: !!(nextProps.isDialog && nextProps.peerId === rootScope.myId),
        meAsNotes: !!nextProps.meAsNotes,
        withVideo: !!nextProps.withVideoAvatar
      });
    }
  };

  const setManualState = (next = {}) => {
    manualState = {...manualState, ...next};
    if(next.icon !== undefined) manualIcon = next.icon;
    if(next.color !== undefined) manualColor = next.color;
    renderSnapshot();
  };

  const render = async(nextProps) => {
    if(disposed) return;
    if(nextProps) {
      Object.assign(props, nextProps);
      if('peerId' in nextProps) {
        element.dataset.peerId = props.peerId === undefined ? '' : String(props.peerId);
      }
    }
    activeImageToken++;
    strippedThumb = undefined;
    strippedThumbToken = 0;
    resetRenderedImage();
    if(props.asAllChats) {
      setManualState({icon: 'round_chats_filled'});
      resolveReady();
      return;
    }
    if(props.peerTitle !== undefined) {
      setManualState({abbreviature: documentFragmentToNodes(wrapAbbreviation(props.peerTitle)), color: getPeerAvatarColorByPeer(getPeerForAvatar(props))});
      resolveReady();
      return;
    }
    if(props.threadId) {
      const peerId = apiManagerProxy.isMonoforum?.(props.peerId) ? props.threadId : props.peerId;
      const topic = await rootScope.managers.dialogsStorage.getForumTopic(peerId, props.threadId);
      if(disposed) return;
      const {wrapTopicIcon} = await import('@components/wrappers/messageActionTextNewUnsafe');
      topicIcon = await wrapTopicIcon({...props.wrapOptions, middleware, topic, lazyLoadQueue: false});
      if(disposed) return;
      setManualState({});
      renderSnapshot();
      resolveReady();
      return;
    }
    manualIcon = undefined;
    manualColor = undefined;
    manualState = {};
    topicIcon = undefined;
    renderSnapshot();
    updateController(props);
  };

  if(props.peerTitle === undefined && !props.asAllChats && !props.threadId) {
    controller = createSessionAvatarController({
      middleware,
      meAsNotes: !!props.meAsNotes,
      peer: props.peer,
      peerId: props.peerId,
      savedMessages: !!(props.isDialog && props.peerId === rootScope.myId),
      size,
      withVideo: !!props.withVideoAvatar
    });
    listeners.push(controller.subscribe((next) => {
      snapshot = next;
      renderSnapshot();
    }));
  }

  const dispose = () => {
    if(disposed) return;
    disposed = true;
    activeImageToken++;
    listeners.splice(0).forEach((unsubscribe) => unsubscribe());
    controller?.dispose();
    ownedMiddleware?.destroy();
    readyPromise.resolve();
    readyThumbPromise.resolve();
    props.lazyLoadQueue?.delete?.({div: element});
  };
  if(typeof middleware.onDestroy === 'function') middleware.onDestroy(dispose);

  const avatar = {
    element,
    node: element,
    ready: () => readyState,
    readyPromise,
    readyThumbPromise,
    render,
    setIcon(icon) {
      manualIcon = icon;
      renderSnapshot();
    },
    setStoriesSegments(value) {
      stories.setStoriesSegments(value);
      renderSnapshot();
    },
    setIsSubscribed(value) {
      manualState.isSubscribed = value;
      renderSnapshot();
    },
    setAutoDeletePeriod(value) {
      manualState.autoDeletePeriod = value;
      renderSnapshot();
    },
    updateStoriesSegments: async() => {
      if(!props.withStories || (props.peerId === rootScope.myId && props.isDialog)) return;
      const result = props.storyId
        ? {cached: true, result: Promise.resolve([{length: 1, type: await rootScope.managers.appStoriesManager.getUnreadType(props.peerId, props.storyId)}])}
        : readSwrThenFetch(peerStoriesSegmentsStore, props.peerId);
      const segments = await result.result;
      avatar.setStoriesSegments(segments);
      return segments;
    },
    getMiddleware: () => middleware,
    set: setManualState,
    color: () => manualColor || snapshot.color,
    dispose
  };

  if(props.withStories) {
    const storyListener = () => { void avatar.updateStoriesSegments(); };
    ['peer_stories', 'stories_read', 'story_deleted', 'story_new'].forEach((name) => {
      rootScope.addEventListener(name, storyListener);
      listeners.push(() => rootScope.removeEventListener?.(name, storyListener));
    });
  }
  void render();
  return avatar;
}

export function AvatarNewTsx(props) {
  return AvatarNew(props).element;
}

export function avatarNew(props) {
  return AvatarNew(props);
}
