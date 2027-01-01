import appDialogsManager from '@lib/appDialogsManager';
import {getHeavyAnimationPromise} from '@hooks/useHeavyAnimationCheck';
import Row from '@components/row';
import htmlToDocumentFragment from '@helpers/dom/htmlToDocumentFragment';
import setInnerHTML from '@helpers/dom/setInnerHTML';
import wrapWebPageDescription from '@components/wrappers/webPageDescription';
import wrapWebPageTitle from '@components/wrappers/webPageTitle';
import wrapAbbreviation from '@richTextProcessor/wrapAbbreviation';
import matchUrl from '@richTextProcessor/matchUrl';
import wrapPlainText from '@richTextProcessor/wrapPlainText';
import wrapRichText from '@richTextProcessor/wrapRichText';
import wrapSenderToPeer from '@components/wrappers/senderToPeer';
import wrapSentTime from '@components/wrappers/sentTime';
import wrapDocument from '@components/wrappers/document';
import wrapPhoto from '@components/wrappers/photo';
import wrapVideo from '@components/wrappers/video';
import wrapMediaSpoiler from '@components/wrappers/mediaSpoiler';
import setBlankToAnchor from '@richTextProcessor/setBlankToAnchor';
import SetTransition from '@components/singleTransition';
import liteMode from '@helpers/liteMode';
import {classifyDocumentFileType, syncFilesFilterDOM} from '@components/appSearchSuper/fileTypeFilter';
import backend from '@backend';
import {EntityKind, SearchFilterKind, WebPageKind} from '@backend/model';

export async function processEmptyFilter(searchSuper, {message, searchGroup, mediaTab, stageContainer}) {
  const isSaved = mediaTab.type === 'saved';
  let peerId = isSaved ? backend.model.message.senderPeerId(message) : message.peerId;
  peerId = (await backend.chats.getMigratedTo(peerId)) || peerId;
  const middleware = searchSuper.middleware.get();
  if(!middleware()) {
    return;
  }
  const loadPromises = [];
  const dialogElement = appDialogsManager.addDialogNew({
    dontSetActive: true,
    peerId,
    container: stageContainer || searchGroup?.list || false,
    avatarSize: 'bigger',
    loadPromises,
    wrapOptions: {middleware},
    withStories: true,
    meAsSaved: !isSaved,
    autonomous: isSaved,
    fromName: !peerId ? backend.model.message.fwdFromName(message) : undefined
  });
  const setLastMessagePromise = appDialogsManager.setLastMessageN({
    dialog: backend.model.input.dialogPlaceholder(peerId),
    lastMessage: message,
    dialogElement,
    highlightWord: searchSuper.searchContext.query,
    noForwardIcon: isSaved
  });
  loadPromises.push(setLastMessagePromise);
  return Promise.all(loadPromises).then(() => {
    if(searchGroup) {
      return;
    }
    return {element: dialogElement.container, message};
  });
}

export async function processPhotoVideoFilter(searchSuper, {message, promises, middleware}) {
  const media = backend.model.message.media(message, true);
  const div = document.createElement('div');
  div.classList.add('grid-item');
  let wrapped;
  const size = backend.model.media.choosePhotoSize(media, 200, 200);
  if(!backend.model.media.isPhoto(media)) {
    wrapped = (await wrapVideo({
      doc: media,
      message,
      container: div,
      boxWidth: 0,
      boxHeight: 0,
      lazyLoadQueue: searchSuper.lazyLoadQueue,
      middleware,
      onlyPreview: true,
      withoutPreloader: true,
      noPlayButton: true,
      photoSize: size
    })).thumb;
  } else {
    wrapped = await wrapPhoto({
      photo: media,
      message,
      container: div,
      boxWidth: 0,
      boxHeight: 0,
      lazyLoadQueue: searchSuper.lazyLoadQueue,
      middleware,
      withoutPreloader: true,
      noBlur: true,
      size
    });
  }
  const sensitive = searchSuper.isMessageSensitive(message);
  if(backend.model.media.isSpoiler(message.media) || sensitive) {
    const mediaSpoiler = await wrapMediaSpoiler({
      animationGroup: 'chat',
      media,
      middleware,
      sensitive,
      width: 140,
      height: 140,
      multiply: 0.3
    });
    div.append(mediaSpoiler);
  }
  [wrapped?.images?.thumb, wrapped?.images?.full].filter(Boolean).forEach((image) => {
    image.classList.add('grid-item-media');
  });
  if(wrapped?.loadPromises?.thumb) {
    promises.push(wrapped.loadPromises.thumb);
  }
  return {element: div, message};
}

export async function processDocumentFilter(searchSuper, {message, inputFilter, middleware}) {
  const document = backend.model.message.media(message, true);
  const showSender = searchSuper.showSender || ['voice', 'round'].includes(document.type);
  const div = await wrapDocument({
    message,
    middleware,
    withTime: !showSender,
    fontWeight: 400,
    voiceAsMusic: true,
    showSender,
    searchContext: searchSuper.copySearchContext(inputFilter, searchSuper.nextRates.files, false),
    lazyLoadQueue: searchSuper.lazyLoadQueue,
    autoDownloadSize: 0,
    getSize: () => 320
  });
  if(['audio', 'voice', 'round'].includes(document.type)) {
    div.classList.add('audio-48');
  }
  if(inputFilter === SearchFilterKind.DOCUMENT) {
    div.dataset.fileTypeCategory = classifyDocumentFileType(document);
  }
  return {message, element: div};
}

export async function processUrlFilter(searchSuper, {message, promises, middleware}) {
  let webPage = message.media?.webpage;
  if(!webPage) {
    const entity = message.totalEntities ?
      message.totalEntities.find((e) => {
        const kind = backend.model.entity.kind(e);
        return kind === EntityKind.URL || kind === EntityKind.TEXT_URL;
      }) :
      null;
    let url;
    let display_url;
    let sliced;
    if(!entity) {
      const match = matchUrl(backend.model.message.text(message));
      if(!match) {
        return;
      }
      url = match[0];
    } else {
      sliced = backend.model.message.text(message).slice(entity.offset, entity.offset + entity.length);
    }
    url = backend.model.entity.kind(entity) === EntityKind.TEXT_URL ? entity.url : (url || sliced);
    display_url = url;
    const same = backend.model.message.text(message) === url;
    if(!url.match(/^(ftp|http|https):\/\//)) {
      display_url = 'https://' + url;
      url = url.includes('@') ? url : 'https://' + url;
    }
    display_url = new URL(display_url).hostname;
    webPage = backend.model.input.webPagePreview({
      url,
      displayUrl: display_url,
      description: same ? undefined : backend.model.message.text(message)
    });
  }
  if(backend.model.media.webPageKind(webPage) === WebPageKind.EMPTY) {
    return;
  }
  const previewDiv = document.createElement('div');
  previewDiv.classList.add('preview');
  const webPageDetails = backend.model.media.webPageDetails(webPage);
  if(webPage.photo) {
    wrapPhoto({
      container: previewDiv,
      message: null,
      photo: webPage.photo,
      boxWidth: 0,
      boxHeight: 0,
      withoutPreloader: true,
      lazyLoadQueue: searchSuper.lazyLoadQueue,
      middleware,
      size: backend.model.media.choosePhotoSize(webPage.photo, 60, 60, false),
      loadPromises: promises,
      noBlur: true
    });
  } else {
    previewDiv.classList.add('empty');
    setInnerHTML(
      previewDiv,
      wrapAbbreviation(webPage.title || webPageDetails?.displayUrl || webPage.description || webPage.url, true)
    );
  }
  const title = wrapWebPageTitle(webPage);
  const subtitleFragment = wrapWebPageDescription(webPage);
  const aFragment = htmlToDocumentFragment(wrapRichText(webPage.url || ''));
  const a = aFragment.firstElementChild;
  const aIsAnchor = a instanceof HTMLAnchorElement;
  if(aIsAnchor) {
    try {
      a.innerText = decodeURIComponent(a.href);
    } catch{}
  }
  if(subtitleFragment.firstChild) {
    subtitleFragment.append('\n');
  }
  subtitleFragment.append(a);
  if(searchSuper.showSender) {
    subtitleFragment.append('\n', await wrapSenderToPeer(message));
  }
  if(!title.textContent) {
    title.append(wrapPlainText((webPageDetails?.displayUrl || '').split('/', 1)[0]));
  }
  const row = new Row({
    title,
    titleRight: wrapSentTime(message),
    subtitle: subtitleFragment,
    havePadding: true,
    clickable: true,
    noRipple: true,
    asLink: aIsAnchor
  });
  if(aIsAnchor) {
    row.container.href = a.href;
    const onClick = a.getAttribute('onclick');
    onClick && row.container.setAttribute('onclick', onClick);
    if(a.target === '_blank') {
      setBlankToAnchor(row.container);
    }
  }
  row.applyMediaElement(previewDiv, 'big');
  if(row.container.textContent.trim().length) {
    return {message, element: row.container};
  }
}

export async function performSearchResult(searchSuper, {messages, mediaTab, canAnimateIn = false, append = true}) {
  const elemsToAppend = [];
  const sharedMediaDiv = mediaTab.contentTab;
  const promises = [];
  const middleware = searchSuper.middleware.get();
  const isSaved = mediaTab.type === 'saved';
  let inputFilter = mediaTab.inputFilter;
  await getHeavyAnimationPromise();
  if(!middleware()) {
    return 0;
  }
  let searchGroup;
  if(inputFilter === SearchFilterKind.PHOTO_VIDEO && !!searchSuper.searchContext.query.trim()) {
    inputFilter = SearchFilterKind.EMPTY;
    searchGroup = searchSuper.searchGroupMedia;
    sharedMediaDiv.append(searchGroup.container);
  } else if(inputFilter === SearchFilterKind.EMPTY && !isSaved) {
    searchGroup = searchSuper.searchGroups.messages;
  }
  const isPendingClear = !!searchSuper.pendingClearTabs?.has(mediaTab.type);
  if(!isPendingClear && canAnimateIn && liteMode.isAvailable('animations') && searchGroup?.container) {
    searchGroup.container.classList.add('is-hidden');
    setTimeout(() => SetTransition({
      element: searchGroup.container,
      className: 'is-visible',
      forwards: true,
      duration: 250,
      onTransitionEnd: () => {
        searchGroup.container.classList.remove('is-hidden');
        searchGroup.container.classList.remove('is-visible');
      }
    }), 100);
  }
  const stagingGrid = mediaTab.type === 'media' && searchSuper.mediaFilterStagingItemsTab;
  const stageContainer = (isPendingClear || stagingGrid) && searchGroup ? document.createDocumentFragment() : undefined;
  const options = {
    elemsToAppend,
    inputFilter,
    message: undefined,
    middleware,
    promises,
    searchGroup,
    mediaTab,
    stageContainer
  };
  let processCallback;
  switch(inputFilter) {
    case SearchFilterKind.EMPTY:
      processCallback = searchSuper.processEmptyFilter;
      break;
    case SearchFilterKind.PHOTOS:
    case SearchFilterKind.PHOTO_VIDEO:
    case SearchFilterKind.VIDEO:
    case SearchFilterKind.GIF:
      processCallback = searchSuper.processPhotoVideoFilter;
      break;
    case SearchFilterKind.VOICE:
    case SearchFilterKind.ROUND_VOICE:
    case SearchFilterKind.MUSIC:
    case SearchFilterKind.DOCUMENT:
      processCallback = searchSuper.processDocumentFilter;
      break;
    case SearchFilterKind.URL:
      processCallback = searchSuper.processUrlFilter;
      break;
    default:
      break;
  }
  if(processCallback) {
    processCallback = processCallback.bind(searchSuper);
    const results = messages.map(async(message) => {
      try {
        return await processCallback({...options, message});
      } catch(err) {
        searchSuper.log.error('error rendering filter', inputFilter, options, message, err);
      }
    });
    const awaited = (await Promise.all(results)).filter(Boolean);
    if(!middleware()) {
      return 0;
    }
    elemsToAppend.push(...awaited);
  }
  if(searchSuper.loadMutex) {
    promises.push(searchSuper.loadMutex);
  }
  if(promises.length) {
    await Promise.all(promises);
    if(!middleware()) {
      return 0;
    }
  }
  if(stagingGrid) {
    searchSuper.mediaFilterStagingList = stageContainer;
  } else if(searchSuper.pendingClearTabs?.delete(mediaTab.type)) {
    if(searchGroup) {
      searchGroup.clear();
      if(stageContainer?.childNodes.length) {
        searchGroup.list.append(stageContainer);
      }
    } else {
      searchSuper.tabs[inputFilter]?.replaceChildren();
    }
  } else if(stageContainer?.childNodes.length && searchGroup) {
    searchGroup.list.append(stageContainer);
  }
  const showSearchGroupAnyway = mediaTab.type === 'chats' && searchGroup.createPlaceholder;
  if(searchGroup && (searchGroup.list.childElementCount || showSearchGroupAnyway)) {
    searchGroup.setActive();
    if(!searchGroup.list?.childElementCount && searchGroup.createPlaceholder) {
      searchGroup.addPlaceholder(searchGroup.createPlaceholder());
    }
  }
  const length = elemsToAppend.length;
  if(length) {
    const method = append ? 'append' : 'prepend';
    const threadId = isSaved ? searchSuper.searchContext.peerId : undefined;
    const container = searchSuper.tabs[inputFilter];
    elemsToAppend.forEach((details) => {
      const {element, message} = details;
      element.classList.add('search-super-item');
      element.dataset.mid = '' + backend.model.message.id(message);
      element.dataset.peerId = '' + message.peerId;
      element.dataset.timestamp = '' + backend.model.message.date(message);
      threadId && (element.dataset.threadId = '' + threadId);
      container[method](element);
      if(searchSuper.selection?.isSelecting) {
        searchSuper.selection.toggleElementCheckbox(element, true);
      }
    });
    if(mediaTab.type === 'files') {
      syncFilesFilterDOM(searchSuper);
    }
    if(isSaved) {
      let chatlist = sharedMediaDiv.querySelector('.chatlist');
      if(!chatlist) {
        chatlist = appDialogsManager.createChatList({new: true});
        container.append(chatlist);
        appDialogsManager.setListClickListener({
          list: chatlist,
          onFound: () => {
            if(searchSuper.selection.isSelecting) {
              return false;
            }
          },
          withContext: undefined,
          autonomous: true,
          openInner: true
        });
      }
    }
  }
  searchSuper.afterPerforming(inputFilter === SearchFilterKind.EMPTY ? 1 : length, mediaTab);
  return length;
}
