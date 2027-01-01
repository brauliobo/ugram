import {getMiddleware} from '@helpers/middleware';
import deferredPromise from '@helpers/cancellablePromise';
import deepEqual from '@helpers/object/deepEqual';
import {readSwrThenFetch} from '@helpers/fromLocalThenFetch';
import {peerStoriesSegmentsStore} from '@stores/uiQueries';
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
import backend, {BACKEND_EVENTS} from '@backend';
import host from '@/host';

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
    let hasSetSegments = false;
    return {
      setStoriesSegments(next) {
        const normalized = next?.length ? next.map((segment) => ({...segment})) : undefined;
        if(hasSetSegments && deepEqual(segments, normalized)) {
          return false;
        }
        hasSetSegments = true;
        segments = normalized;
        props.onStatus?.(!!segments?.length);
        return true;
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
  let hasSetSegments = false;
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
      const normalized = next?.length ? next.map((segment) => ({...segment})) : undefined;
      if(hasSetSegments && deepEqual(segments, normalized)) {
        return false;
      }
      hasSetSegments = true;
      segments = normalized;
      render();
      return true;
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
  const cacheContext = host.caches.peekThumbContext(photo, photoSize?.type);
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
  if(props.peer) return props.peer;
  const activeBackend = props.accountBackend || backend;
  return activeBackend.peers.peek(props.peerId);
}

function getInitialsForAvatar(props, snapshot) {
  if(props.peerTitle !== undefined) return documentFragmentToNodes(wrapAbbreviation(props.peerTitle));
  if(snapshot.initials) return [snapshot.initials];
  const peer = getPeerForAvatar(props);
  return peer ? documentFragmentToNodes(getPeerInitials(peer, props.accountBackend || backend)) : [];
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
  let previousImageEl;
  let renderedImageLoaded = false;
  let renderedVideoUrl;
  let renderedVideoEl;
  let renderedIconName;
  let renderedIconEl;
  let renderedTopicEl;
  let renderedAbbreviationEl;
  let renderedStarEl;
  let renderedTimerPeriod;
  let renderedTimerEl;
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

  const insertBeforeAnchor = (node, anchor) => {
    if(!node) return;
    if(anchor && anchor.parentNode === element) {
      if(node.parentNode !== element || node.nextSibling !== anchor) {
        element.insertBefore(node, anchor);
      }
      return;
    }
    if(node.parentNode !== element) {
      element.append(node);
    }
  };

  const getPrimaryAnchor = () => renderedVideoEl || renderedStarEl || renderedTimerEl;

  const resetRenderedImage = () => {
    previousImageEl?.remove();
    previousImageEl = undefined;
    renderedImageEl?.remove();
    renderedImageUrl = undefined;
    renderedImageEl = undefined;
    renderedImageLoaded = false;
  };

  const renderMedia = (url, token) => {
    if(!url || token !== activeImageToken || disposed) return;
    const primaryAnchor = getPrimaryAnchor();
    if(renderedImageEl && renderedImageUrl === url) {
      if(strippedThumb && !renderedImageLoaded && strippedThumb.parentNode !== element) {
        insertBeforeAnchor(strippedThumb, renderedImageEl.parentNode === element ? renderedImageEl : primaryAnchor);
      }
      if(renderedImageEl.parentNode !== element) {
        insertBeforeAnchor(renderedImageEl, primaryAnchor);
      }
      if(renderedImageLoaded) {
        resolveReady();
      }
      return;
    }
    const hadLoadedImage = renderedImageLoaded && !!renderedImageEl && renderedImageEl.parentNode === element;
    if(hadLoadedImage) {
      previousImageEl?.remove();
      previousImageEl = renderedImageEl;
    } else {
      previousImageEl?.remove();
      previousImageEl = undefined;
      renderedImageEl?.remove();
    }
    const image = document.createElement('img');
    image.className = classNames('avatar-photo', 'identity-circle__fill', !props.noFadeIn && !hadLoadedImage && 'fade-in');
    image.alt = '';
    renderedImageUrl = url;
    renderedImageEl = image;
    renderedImageLoaded = false;
    if(strippedThumb && !hadLoadedImage && strippedThumb.parentNode !== element) {
      insertBeforeAnchor(strippedThumb, primaryAnchor);
    }
    let reportedFailure = false;
    const handleImageFailure = () => {
      if(reportedFailure || token !== activeImageToken || disposed || renderedImageEl !== image) return;
      reportedFailure = true;
      forgetLoadedURL(url);
      resetRenderedImage();
      controller?.imageFailed(new Error('Avatar image failed to render'));
    };
    image.addEventListener('error', handleImageFailure, {once: true});
    // Decode off-DOM before mounting so an unloaded or revoked blob URL never
    // flashes a broken image icon while initials or strippedThumb are visible.
    Promise.resolve(renderImageFromUrlPromise(image, url, props.useCache, props.processImageOnLoad)).then((rendered) => {
      if(token !== activeImageToken || disposed || renderedImageEl !== image) return;
      if(!rendered) {
        handleImageFailure();
        return;
      }
      renderedImageLoaded = true;
      insertBeforeAnchor(image, getPrimaryAnchor());
      image.classList.remove('fade-in');
      strippedThumb?.remove();
      renderedAbbreviationEl?.remove();
      renderedAbbreviationEl = undefined;
      previousImageEl?.remove();
      previousImageEl = undefined;
      resolveReady();
    });
  };

  const loadStrippedThumb = () => {
    const activeBackend = props.accountBackend || backend;
    const peer = getPeerForAvatar(props);
    const photo = activeBackend.model.peer.photo(peer);
    const thumbBytes = activeBackend.model.media.strippedThumb(photo);
    if(!thumbBytes || strippedThumbToken === activeImageToken) return;
    const token = activeImageToken;
    strippedThumbToken = token;
    let previewUrl;
    try {
      previewUrl = getPreviewURLFromBytes(thumbBytes);
    } catch(_err) {
      return;
    }
    if(!previewUrl) return;
    const image = document.createElement('img');
    image.className = 'avatar-photo avatar-photo-thumbnail identity-circle__fill';
    image.alt = '';
    // Keep initials visible until the stripped preview actually decodes cleanly;
    // never assign or mount an unloaded/corrupt <img>.
    Promise.resolve(renderImageFromUrlPromise(image, previewUrl, props.useCache, props.processImageOnLoad)).then((rendered) => {
      if(token !== activeImageToken || disposed) return;
      if(rendered) {
        strippedThumb = image;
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

    const mode = icon ? 'icon' :
      topicIcon ? 'topic' :
      (snapshot.imageUrl && !snapshot.imageError) ? 'image' :
      strippedThumb ? 'thumb' :
      'abbreviation';

    if(mode !== 'icon' && renderedIconEl) {
      renderedIconEl.remove();
      renderedIconEl = undefined;
      renderedIconName = undefined;
    }
    if(mode !== 'topic' && renderedTopicEl) {
      renderedTopicEl.remove();
      renderedTopicEl = undefined;
    }
    if(mode !== 'image') {
      resetRenderedImage();
    }
    if(mode !== 'thumb' && mode !== 'image') {
      strippedThumb?.remove();
    }
    if(mode !== 'abbreviation' && !(mode === 'image' && !renderedImageLoaded && !strippedThumb) && renderedAbbreviationEl) {
      renderedAbbreviationEl.remove();
      renderedAbbreviationEl = undefined;
    }

    const primaryAnchor = getPrimaryAnchor();
    if(mode === 'icon') {
      if(renderedIconName !== icon || !renderedIconEl || renderedIconEl.parentNode !== element) {
        renderedIconEl?.remove();
        renderedIconName = icon;
        renderedIconEl = Icon(icon, 'avatar-icon', 'identity-circle__content', `avatar-icon-${icon}`);
        insertBeforeAnchor(renderedIconEl, primaryAnchor);
      }
    } else if(mode === 'topic') {
      if(renderedTopicEl !== topicIcon || topicIcon.parentNode !== element) {
        renderedTopicEl?.remove();
        renderedTopicEl = topicIcon;
        insertBeforeAnchor(renderedTopicEl, primaryAnchor);
      }
    } else if(mode === 'image') {
      if(!renderedImageLoaded && !strippedThumb && !renderedAbbreviationEl) {
        const fallbackContent = manualState.abbreviature || getInitialsForAvatar(props, snapshot);
        if(fallbackContent?.length) {
          renderedAbbreviationEl = document.createElement('span');
          renderedAbbreviationEl.className = 'avatar-abbreviation identity-circle__content';
          appendContent(renderedAbbreviationEl, fallbackContent);
          insertBeforeAnchor(renderedAbbreviationEl, primaryAnchor);
        }
      }
      renderMedia(snapshot.imageUrl, activeImageToken);
    } else if(mode === 'thumb') {
      if(strippedThumb.parentNode !== element) {
        insertBeforeAnchor(strippedThumb, primaryAnchor);
      }
    } else {
      const content = manualState.abbreviature || getInitialsForAvatar(props, snapshot);
      if(!renderedAbbreviationEl) {
        renderedAbbreviationEl = document.createElement('span');
        renderedAbbreviationEl.className = 'avatar-abbreviation identity-circle__content';
      }
      const isSingleString = Array.isArray(content) && content.length === 1 && typeof content[0] === 'string';
      if(
        !isSingleString ||
        renderedAbbreviationEl.childNodes.length !== 1 ||
        renderedAbbreviationEl.firstChild?.nodeType !== Node.TEXT_NODE ||
        renderedAbbreviationEl.textContent !== content[0]
      ) {
        renderedAbbreviationEl.replaceChildren();
        appendContent(renderedAbbreviationEl, content);
      }
      if(renderedAbbreviationEl.parentNode !== element) {
        insertBeforeAnchor(renderedAbbreviationEl, primaryAnchor);
      }
    }

    const wantVideo = !!(snapshot.videoUrl && !snapshot.imageError);
    if(!wantVideo) {
      if(renderedVideoEl) {
        renderedVideoEl.remove();
        renderedVideoEl = undefined;
        renderedVideoUrl = undefined;
      }
    } else if(!renderedVideoEl || renderedVideoUrl !== snapshot.videoUrl || renderedVideoEl.parentNode !== element) {
      renderedVideoEl?.remove();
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
      if(snapshot.videoStartTs) {
        const startTs = snapshot.videoStartTs;
        video.addEventListener('loadedmetadata', () => {
          video.currentTime = startTs;
        });
      }
      renderedVideoEl = video;
      renderedVideoUrl = snapshot.videoUrl;
      insertBeforeAnchor(video, renderedStarEl || renderedTimerEl);
    }

    const wantStar = !!(snapshot.subscribed || manualState.isSubscribed);
    if(!wantStar) {
      if(renderedStarEl) {
        renderedStarEl.remove();
        renderedStarEl = undefined;
      }
    } else if(!renderedStarEl || renderedStarEl.parentNode !== element) {
      renderedStarEl = currencyStarIcon({class: 'avatar-star', stroke: true});
      if(renderedStarEl) {
        insertBeforeAnchor(renderedStarEl, renderedTimerEl);
      }
    }

    const period = props.autoDeletePeriod ?? manualState.autoDeletePeriod;
    if(!period) {
      if(renderedTimerEl) {
        renderedTimerEl.remove();
        renderedTimerEl = undefined;
        renderedTimerPeriod = undefined;
      }
    } else if(!renderedTimerEl || renderedTimerPeriod !== period || renderedTimerEl.parentNode !== element) {
      renderedTimerEl?.remove();
      const timer = document.createElement('div');
      timer.className = 'avatar-auto-delete-timer';
      const background = document.createElement('div');
      background.className = 'avatar-auto-delete-timer__background avatar-auto-delete-timer__background--color';
      const iconElement = document.createElement('div');
      iconElement.className = 'avatar-auto-delete-timer__icon';
      iconElement.append(createAutoDeleteIcon(period));
      timer.append(background, iconElement);
      renderedTimerEl = timer;
      renderedTimerPeriod = period;
      element.append(timer);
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
        savedMessages: !!(nextProps.isDialog && nextProps.peerId === backend.session.peekMyId()),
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
      const activeBackend = props.accountBackend || backend;
      setManualState({
        abbreviature: documentFragmentToNodes(wrapAbbreviation(props.peerTitle)),
        color: activeBackend.model.peer.avatarColor(getPeerForAvatar(props))
      });
      resolveReady();
      return;
    }
    if(props.threadId) {
      const peerId = backend.model.peer.isMonoforum(backend.peers.peek(props.peerId)) ? props.threadId : props.peerId;
      const topic = await backend.dialogs.getForumTopic(peerId, props.threadId);
      if(disposed) return;
      const {wrapTopicIcon} = await import('@components/wrappers/messageActionTextNewUnsafe');
      const wrapped = await wrapTopicIcon({...props.wrapOptions, middleware, topic, lazyLoadQueue: false});
      if(disposed) return;
      if(wrapped instanceof DocumentFragment) {
        if(wrapped.childElementCount === 1 && wrapped.firstElementChild) {
          topicIcon = wrapped.firstElementChild;
        } else {
          const container = document.createElement('span');
          container.className = 'avatar-topic-icon identity-circle__content';
          container.append(wrapped);
          topicIcon = container;
        }
      } else {
        topicIcon = wrapped;
      }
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
      savedMessages: !!(props.isDialog && props.peerId === backend.session.peekMyId()),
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
      if(!stories.setStoriesSegments(value)) return;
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
      if(!props.withStories || (props.peerId === backend.session.peekMyId() && props.isDialog)) return;
      const result = props.storyId
        ? {cached: true, result: Promise.resolve([{length: 1, type: await backend.stories.getUnreadType({peerId: props.peerId, storyId: props.storyId})}])}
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
    const storyListener = (payload) => {
      const eventPeerId = payload?.peerId ?? payload;
      if(eventPeerId === undefined || eventPeerId !== props.peerId) return;
      void avatar.updateStoriesSegments();
    };
    [BACKEND_EVENTS.PEER_STORIES, BACKEND_EVENTS.STORIES_READ, BACKEND_EVENTS.STORY_DELETED, BACKEND_EVENTS.STORY_NEW].forEach((name) => listeners.push(backend.events.on(name, storyListener)));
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
