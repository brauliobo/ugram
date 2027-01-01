import appImManager from '@lib/appImManager';
import AppSearchSuper from '@components/appSearchSuper';
import {getSharedMediaFilters, getSharedMediaInputFilter} from '@components/sharedMediaFilters';
import TransitionSlider from '@components/transition';
import {AppEditBotTab, AppEditTopicTab} from '@components/solidJsTabs/tabs';
import {AppChatAdministratorsTab, AppChatMembersTab} from '@components/solidJsTabs/tabs/chatManagementTabs';
import {openEditPeerModal} from '@components/profile/editPeerModalMount';
import {openEditContactModal} from '@components/profile/editContactModalMount';
import PopupElement from '@components/popups';
import PopupDeleteDialog from '@components/popups/deleteDialog';
import showStarsRatingPopup from '@components/popups/starsRating';
import {openSavedMusic} from '@components/sidebarRight/tabs/savedMusic';
import {copyTextToClipboard} from '@helpers/clipboard';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import Button from '@components/button';
import ButtonIcon from '@components/buttonIcon';
import I18n, {i18n} from '@lib/langPack';
import ButtonCorner from '@components/buttonCorner';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import {createPeerProfileMount} from '@components/profile/peerProfileMount';
import showShareContactPicker from '@components/profile/shareContact';
import {showPeerReport} from '@components/popups/reportAd';
import showBirthdayPopup from '@components/popups/birthday';
import liteMode from '@helpers/liteMode';
import addChatUsers from '@components/addChatUsers';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import ButtonMenuToggle, {createButtonMenuVisibility} from '@components/buttonMenuToggle';
import {useIsFrozen} from '@stores/appState';
import {profileStarGiftsButtonMenu} from '@components/stargifts/profileList';
import {profileStoriesButtonMenu} from '@components/stories/profileList';
import {openAvatarPhotoViewer, openPinnedGiftViewer} from '@components/mediaViewer/profileDetailViewerMount';
import namedPromises from '@helpers/namedPromises';
import createButtonMenuCheckboxFilters from '@components/buttonMenuCheckboxFilters';
import createContextMenu from '@helpers/dom/createContextMenu';
import findUpClassName from '@helpers/dom/findUpClassName';
import {toastNew} from '@components/toast';
import {canSetMainProfileTabForMediaType, getMediaTypeForProfileTab, getProfileTabForMediaType} from '@components/sharedMediaProfileTab';
import appSidebarRight from '@components/sidebarRight';
import backend, {BACKEND_EVENTS} from '@backend';
import {ChatRight, SearchFilterKind} from '@backend/model';

const historiesStorage = {};

const MEDIA_COUNTER_LANG_KEYS = {
  photos: 'Photos',
  videos: 'Videos'
};

const TitleIndex = {
  Profile: 0,
  Media: 1
};

export default function initSharedMedia(tab) {
  let hideButtonMenu = false;
  let updateButtonMenuVisibility = () => {};
  let activeProfileMount;

  const getHistoryStorage = (peerId, threadId) => {
    const peerStorage = historiesStorage[peerId] ?? (historiesStorage[peerId] = {});
    return peerStorage[threadId] ?? (peerStorage[threadId] = {});
  };

  const setQuery = () => {
    const {peerId, threadId} = tab;
    const historyStorage = getHistoryStorage(peerId, threadId);
    const savedStorage = getHistoryStorage(backend.session.peekMyId(), peerId);
    historyStorage[SearchFilterKind.EMPTY] = savedStorage[SearchFilterKind.EMPTY] ?? (savedStorage[SearchFilterKind.EMPTY] = []);
    tab.searchSuper.setQuery({
      peerId,
      threadId,
      historyStorage
    });
  };

  const cleanupHTML = async() => {
    const isAnyChat = tab.peerId.isAnyChat();
    const [canViewMembers, hasInviteRights] = await Promise.all([
      isAnyChat ? tab.searchSuper.canViewMembers() : false,
      isAnyChat ? backend.peers.get(tab.peerId).then((chat) => backend.model.peer.hasRights(chat, ChatRight.INVITE_USERS)) : false
    ]);
    return () => {
      editBtn.classList.add('hide');
      tab.searchSuper.cleanupHTML();
      tab.container.classList.toggle('can-add-members', canViewMembers && hasInviteRights);
    };
  };

  const changeTitleKey = async() => {
    const {peerId, threadId} = tab;
    const isSavedDialog = !!(peerId === backend.session.peekMyId() && threadId);
    const usePeerId = isSavedDialog ? threadId : peerId;
    const {peer, peerTitle} = await namedPromises({
      peer: backend.peers.get(usePeerId),
      peerTitle: wrapPeerTitle({
        peerId,
        threadId: isSavedDialog ? undefined : threadId,
        meAsNotes: isSavedDialog && threadId === backend.session.peekMyId(),
        dialog: true
      })
    });
    const isForum = backend.model.peer.isForum(peer);
    const isBotforum = backend.model.peer.isBotForumView(peer);
    const isBroadcast = backend.model.peer.isBroadcastChannel(peer);
    const isBot = backend.model.peer.isBot(peer);
    const titleKey = (() => {
      if((isForum || isBotforum) && threadId) {
        return 'Profile.Info.Topic';
      } else if(isBot) {
        return 'Profile.Info.Bot';
      } else if(isBroadcast) {
        return 'Profile.Info.Channel';
      } else if(usePeerId.isUser()) {
        return 'Profile.Info.User';
      } else {
        return 'Profile.Info.Group';
      }
    })();
    return () => {
      titleI18n.compareAndUpdate({
        key: titleKey
      });
      sharedMediaTitle.replaceChildren(peerTitle);
      hideButtonMenu = isSavedDialog;
      updateButtonMenuVisibility();
    };
  };

  async function toggleEditBtn(manual) {
    const {peerId} = tab;
    let show;
    if(useIsFrozen()) {
      show = false;
    } else if(peerId.isUser()) {
      if(peerId === backend.session.peekMyId()) {
        show = false;
      } else {
        const user = await backend.peers.get(peerId);
        show = backend.model.peer.isSelf(user) || backend.model.peer.isContact(user) || backend.model.peer.isBotCanEdit(user);
      }
    } else {
      const chatId = peerId.toChatId();
      const chat = backend.peers.peek(chatId.toPeerId(true));
      const isTopic = tab.threadId && backend.model.peer.isForum(chat);
      if(isTopic) {
        const topic = await backend.forums.getTopic({peerId, topicId: tab.threadId, cachedOnly: true});
        show = backend.model.dialog.canManageTopic(topic, chat);
      } else {
        // Mirror tdesktop's EditPeerInfoBox::Available — the Edit button is shown to any
        // admin, not only those holding the change_info right, so an admin who can manage
        // members/permissions/etc. can still reach the edit screen.
        if(backend.model.peer.isChannel(chat) && !backend.model.peer.isForbidden(chat)) {
          show = !backend.model.peer.isMonoforum(chat) && (backend.model.peer.hasRights(chat, ChatRight.JUST_ADMIN) || backend.model.peer.hasRights(chat, ChatRight.CHANGE_INFO));
        } else {
          show = backend.model.peer.hasRights(chat, ChatRight.CHANGE_INFO) || backend.model.peer.hasRights(chat, ChatRight.CHANGE_PERMISSIONS);
        }
      }
    }
    const callback = () => {
      editBtn.classList.toggle('hide', !show);
    };
    return manual ? callback : callback();
  }

  const fillProfileElements = async() => {
    if(!tab.peerChanged) {
      return;
    }
    tab.peerChanged = false;
    const callbacks = await Promise.all([
      cleanupHTML(),
      toggleEditBtn(true),
      changeTitleKey(),
      (() => {
        let nextProfileMount;
        if(!tab.noProfile) {
          const openEditContact = () => {
            openEditContactModal({peerId: tab.peerId});
          };
          const focusSearchTab = (type, mediaFilter) => {
            const idx = tab.searchSuper.mediaTabs.findIndex((item) => item.type === type);
            if(idx === -1) return;
            tab.searchSuper.selectTab(idx);
            if(type === 'media' && mediaFilter) {
              applyMediaInputFilter(mediaFilter);
              void tab.searchSuper.setMediaInputFilter(mediaFilter).then((restoredInputFilter) => {
                if(restoredInputFilter) {
                  applyMediaInputFilter(restoredInputFilter);
                }
              });
            }
            tab.searchSuper.scrollToStart();
          };
          nextProfileMount = createPeerProfileMount({
            actions: {
              addContact: openEditContact,
              addMembers: () => addChatUsers({peerId: tab.peerId, slider: tab.slider}),
              birthday: () => showBirthdayPopup({suggestForPeer: tab.peerId}),
              call: () => appImManager.callUser(tab.peerId.toUserId(), 'voice'),
              edit: openEditContact,
              leaveChat: () => {
                if(tab.peerId.isAnyChat()) {
                  PopupElement.createPopup(PopupDeleteDialog, tab.peerId);
                }
              },
              location: (address) => {
                if(address) {
                  copyTextToClipboard(address);
                  toastNew({langPackKey: 'TextCopied'});
                }
              },
              message: () => appImManager.setInnerPeer({peerId: tab.peerId}),
              openAdmins: () => {
                if(tab.peerId.isAnyChat()) {
                  tab.slider.createTab(AppChatAdministratorsTab).open({chatId: tab.peerId.toChatId()});
                }
              },
              openAvatar: () => openAvatarPhotoViewer({peerId: tab.peerId}),
              openBotApp: () => appImManager.setInnerPeer({peerId: tab.peerId}),
              openBotPrivacy: (botInfo) => {
                const url = backend.model.peer.botProfile(botInfo)?.privacyPolicyUrl;
                if(url) {
                  safeWindowOpen(url);
                }
              },
              openCommunity: (community) => community?.peerId && appImManager.setInnerPeer({peerId: community.peerId}),
              openGift: (gift) => openPinnedGiftViewer({gift, peerId: tab.peerId}),
              openGroups: () => focusSearchTab('groups'),
              openMembers: () => {
                const membersTab = tab.searchSuper.mediaTabsMap.get('members');
                if(membersTab && !membersTab.menuTab.classList.contains('hide')) {
                  focusSearchTab('members');
                  return;
                }
                if(tab.peerId.isAnyChat()) {
                  tab.slider.createTab(AppChatMembersTab).open(tab.peerId.toChatId());
                }
              },
              openPersonalChannel: (channel) => channel?.peerId && appImManager.setInnerPeer({peerId: channel.peerId}),
              openPosts: () => focusSearchTab('stories'),
              openRecommendedBot: (recommendedBotPeerId) => recommendedBotPeerId && appImManager.setInnerPeer({peerId: recommendedBotPeerId}),
              openSavedMusic: () => openSavedMusic(tab.slider, tab.peerId),
              openSharedMedia: (item) => item?.mediaTab && focusSearchTab(item.mediaTab, item.mediaFilter),
              openStories: () => focusSearchTab('stories'),
              openStory: () => focusSearchTab('stories'),
              rating: (_value, profile) => {
                if(backend.model.peer.starsRating(profile?.fullPeer)) {
                  showStarsRatingPopup({user: profile.peer, userFull: profile.fullPeer});
                }
              },
              report: () => showPeerReport(tab.peerId),
              share: () => showShareContactPicker({
                appImManager,
                contactPeerId: tab.peerId
              })
            },
            deferSharedMediaCounters: true,
            initialSharedMediaCounters: {
              photos: tab.searchSuper.mediaCounters?.photos || 0,
              videos: tab.searchSuper.mediaCounters?.videos || 0,
              gifs: tab.searchSuper.mediaCounters?.gifs || 0,
              files: tab.searchSuper.counters?.files || 0,
              music: tab.searchSuper.counters?.music || 0,
              links: tab.searchSuper.counters?.links || 0,
              voice: tab.searchSuper.counters?.voice || 0
            },
            middlewareHelper: tab.middlewareHelper,
            peerId: tab.peerId,
            threadId: tab.threadId,
            isDialog: true,
            scrollable: tab.scrollable,
            setCollapsedOn: tab.container,
            searchSuperContainer: tab.searchSuper.container,
            onPinnedGiftsChange: (gifts) => {
              tab.searchSuper.setPinnedGifts(gifts);
            }
          });
        }
        return () => {
          if(activeProfileMount && activeProfileMount !== nextProfileMount) {
            activeProfileMount.dispose();
          }
          activeProfileMount = nextProfileMount;
          if(nextProfileMount) {
            tab.scrollable.append(nextProfileMount.element);
          } else if(tab.noProfile) {
            // * keep same layout
            tab.container.classList.add('profile-container');
            if(!tab.searchSuper.container.parentElement?.classList.contains('profile-content')) {
              const content = document.createElement('div');
              content.classList.add('profile-content');
              tab.searchSuper.container.replaceWith(content);
              content.append(tab.searchSuper.container);
            }
          }
        };
      })()
    ]);
    return () => {
      callbacks.forEach((callback) => {
        callback?.();
      });
    };
  };

  const loadSidebarMedia = (single, justLoad) => {
    return tab.searchSuper.load(single, justLoad);
  };

  const setSearchTab = (type) => {
    const idx = tab.searchSuper.mediaTabs.findIndex((t) => t.type === type);
    if(idx === -1) return;
    tab.searchSuper.selectTab(idx);
  };

  const setLoadMutex = (promise) => {
    tab.searchSuper.loadMutex = promise;
  };

  const _renderNewMessage = (message, peerId = message.peerId, threadId) => {
    const historyStorage = historiesStorage[peerId]?.[threadId];
    if(!historyStorage) return;
    for(const mediaTab of tab.searchSuper.mediaTabs) {
      const inputFilter = mediaTab.inputFilter;
      const history = historyStorage[inputFilter];
      if(!history) {
        continue;
      }
      let filtered;
      if(mediaTab.type === 'saved') {
        filtered = [message].filter((message) => {
          const savedPeerId = backend.model.message.savedPeerId(message);
          return savedPeerId &&
            savedPeerId === tab.searchSuper.searchContext.peerId &&
            !history.some((m) => m.mid === backend.model.message.id(message));
        });
      } else {
        filtered = tab.searchSuper.filterMessagesByType([message], inputFilter);
      }
      if(!filtered.length) {
        continue;
      }
      const toInsert = filtered
        .filter((message) => !history.find((m) => m.mid === backend.model.message.id(message) && m.peerId === message.peerId))
        .map((message) => ({mid: backend.model.message.id(message), peerId: message.peerId}));
      history.unshift(...toInsert);
      if((mediaTab.type === 'saved' ? tab.peerId === threadId : tab.peerId === peerId) &&
        tab.searchSuper.usedFromHistory[inputFilter] !== -1 &&
        tab.threadId === threadId) {
        tab.searchSuper.usedFromHistory[inputFilter] += filtered.length;
        tab.searchSuper.performSearchResult({messages: filtered, mediaTab, append: false}).then((length) => {
          tab.searchSuper.setCounter(mediaTab.type, tab.searchSuper.counters[mediaTab.type] + length);
        });
      }
    }
  };

  const renderNewMessage = async(message) => {
    const {peerId} = message;
    if(tab.peerId !== peerId && !historiesStorage[peerId]) {
      return;
    }
    const isForum = backend.model.peer.isForum(await backend.peers.get(peerId));
    const threadId = backend.model.message.threadId(message, {isForum});
    if(tab.peerId === peerId && tab.threadId === threadId) {
      tab.searchSuper.updateMediaCountersByMessage(message, 1);
    }
    _renderNewMessage(message);
    if(threadId) {
      _renderNewMessage(message, undefined, threadId);
    }
  };

  const _deleteDeletedMessages = (historyStorage, peerId, mids, threadId) => {
    const notFound = new Set();
    for(const mid of mids) {
      for(const mediaTab of tab.searchSuper.mediaTabs) {
        const inputFilter = mediaTab.inputFilter;
        const history = historyStorage[inputFilter];
        if(!history) continue;
        const isGood = mediaTab.type === 'saved' ?
          tab.peerId === threadId :
          tab.peerId === peerId && tab.threadId === threadId;
        const idx = history.findIndex((m) => m.mid === mid);
        if(idx !== -1) {
          history.splice(idx, 1);
        }
        if(isGood) {
          const container = tab.searchSuper.tabs[inputFilter];
          const div = container.querySelector(`[data-mid="${mid}"][data-peer-id="${peerId}"]`);
          if(div) {
            if(tab.searchSuper.selection.isSelecting) {
              tab.searchSuper.selection.toggleByElement(div);
            }
            const divs = container.querySelectorAll('[data-mid][data-peer-id]');
            const divIdx = Array.from(divs).indexOf(div);
            div.remove();
            if(divIdx !== -1 && tab.searchSuper.usedFromHistory[inputFilter] >= (divIdx + 1)) {
              --tab.searchSuper.usedFromHistory[inputFilter];
            }
            tab.searchSuper.setCounter(mediaTab.type, tab.searchSuper.counters[mediaTab.type] - 1);
          } else {
            notFound.add(mediaTab);
          }
        }
      }
    }
    const filters = Array.from(notFound).map((mediaTab) => backend.model.input.searchFilter(mediaTab.inputFilter));
    if(!filters.length) {
      return;
    }
    const middleware = tab.searchSuper.middleware.get();
    tab.searchSuper.getSearchCounters(filters).then((counters) => {
      if(!middleware()) {
        return;
      }
      notFound.forEach((mediaTab) => {
        const counter = counters.find((c) => backend.model.message.searchFilterKind(c.filter) === mediaTab.inputFilter);
        if(counter) {
          tab.searchSuper.setCounter(mediaTab.type, counter.count);
        }
      });
    });
  };

  const deleteDeletedMessages = (peerId, msgs) => {
    if(!backend.supports('messages.search')) return;
    const h = historiesStorage[peerId];
    if(!h) return;
    const mids = [...msgs.keys()];
    for(const threadId in h) {
      _deleteDeletedMessages(h[threadId], peerId, mids, isNaN(+threadId) ? undefined : +threadId);
    }
    if(tab.peerId === peerId) {
      void tab.searchSuper.refreshMediaCounters();
    }
    tab.scrollable.onScroll();
  };

  tab.container.classList.add('shared-media-container');

  // * header
  const newCloseBtn = Button('btn-icon sidebar-close-button', {noRipple: true});
  tab.closeBtn.replaceWith(newCloseBtn);
  tab.closeBtn = newCloseBtn;

  const animatedCloseIcon = document.createElement('div');
  animatedCloseIcon.classList.add('animated-close-icon');
  newCloseBtn.append(animatedCloseIcon);
  if(tab.isFirst) {
    animatedCloseIcon.classList.add('state-back');
  }

  const createTransitionContainer = () => {
    const transitionContainer = document.createElement('div');
    transitionContainer.className = 'transition slide-fade';
    return transitionContainer;
  };

  const transitionContainer = createTransitionContainer();

  const makeTransitionItem = (titleInner, noCounter, title) => {
    const element = document.createElement('div');
    element.classList.add('transition-item');
    title ??= tab.title.cloneNode();
    title.append(titleInner);
    let subtitle;
    if(noCounter) {
      element.append(title);
    } else {
      const rows = document.createElement('div');
      rows.classList.add('sidebar-header__rows');
      subtitle = document.createElement('div');
      subtitle.classList.add('sidebar-header__subtitle');
      rows.append(title, subtitle);
      element.append(rows);
    }
    return {element, title, subtitle};
  };

  const titleI18n = new I18n.IntlElement();
  const transitionFirstItem = makeTransitionItem(titleI18n.element, true, tab.title);
  const editBtn = ButtonIcon('edit');
  let lastMediaTabType;
  let activeMediaInputFilter = SearchFilterKind.PHOTO_VIDEO;
  const mediaFilters = {
    photos: true,
    videos: true
  };
  let mediaCounters;
  const mediaSubtitle = document.createElement('span');
  mediaSubtitle.append(i18n('Loading'));

  const updateMediaSubtitle = () => {
    if(!mediaCounters) {
      return;
    }
    if(activeMediaInputFilter === SearchFilterKind.GIF) {
      mediaSubtitle.replaceChildren(i18n('GIFs', [mediaCounters.gifs || 0]));
      return;
    }
    const enabled = Object.keys(MEDIA_COUNTER_LANG_KEYS)
      .filter((key) => mediaFilters[key]);
    // don't mention a type that has nothing, but never end up with an empty subtitle
    const nonEmpty = enabled.filter((key) => mediaCounters[key]);
    const parts = [];
    for(const key of nonEmpty.length ? nonEmpty : enabled.slice(0, 1)) {
      if(parts.length) {
        parts.push(document.createTextNode(', '));
      }
      parts.push(i18n(MEDIA_COUNTER_LANG_KEYS[key], [mediaCounters[key]]));
    }
    mediaSubtitle.replaceChildren(...parts);
  };

  const applyMediaInputFilter = (inputFilter) => {
    activeMediaInputFilter = inputFilter || SearchFilterKind.PHOTO_VIDEO;
    if(activeMediaInputFilter === SearchFilterKind.GIF) {
      mediaFilters.photos = false;
      mediaFilters.videos = false;
      mediaFilterCheckboxFields.photos.checked = false;
      mediaFilterCheckboxFields.videos.checked = false;
      updateMediaSubtitle();
      return;
    }
    const filters = getSharedMediaFilters(activeMediaInputFilter);
    Object.assign(mediaFilters, filters);
    mediaFilterCheckboxFields.photos.checked = filters.photos;
    mediaFilterCheckboxFields.videos.checked = filters.videos;
    updateMediaSubtitle();
  };

  const {checkboxFields: mediaFilterCheckboxFields, toggleFilter: toggleMediaFilter} = createButtonMenuCheckboxFilters({
    filterGroups: [['photos', 'videos']],
    getState: () => mediaFilters,
    onChange: (changes) => {
      Object.assign(mediaFilters, changes);
      const inputFilter = getSharedMediaInputFilter(mediaFilters);
      activeMediaInputFilter = inputFilter;
      updateMediaSubtitle();
      void tab.searchSuper.setMediaInputFilter(inputFilter).then((restoredInputFilter) => {
        if(restoredInputFilter) {
          applyMediaInputFilter(restoredInputFilter);
        }
      });
    }
  });

  const btnMenuButtons = [
    {
      icon: 'message',
      text: 'SavedViewAsMessages',
      onClick: () => {
        appImManager.toggleViewAsMessages(backend.session.peekMyId(), true);
      },
      verify: () => tab.peerId === backend.session.peekMyId() && tab.isFirst
    },
    {
      checkboxField: mediaFilterCheckboxFields.photos,
      text: 'AutoDownloadPhotos',
      onClick: () => toggleMediaFilter('photos'),
      verify: () => lastMediaTabType === 'media'
    },
    {
      checkboxField: mediaFilterCheckboxFields.videos,
      text: 'AutoDownloadVideos',
      onClick: () => toggleMediaFilter('videos'),
      verify: () => lastMediaTabType === 'media'
    },
    ...profileStoriesButtonMenu({
      peerId: tab.peerId,
      slider: tab.slider,
      verify: () => lastMediaTabType === 'stories',
      canEdit: () => {
        if(tab.peerId === backend.session.peekMyId()) return true;
        if(tab.peerId.isAnyChat()) {
          return backend.peers.get(tab.peerId).then((chat) => backend.model.peer.hasRights(chat, ChatRight.EDIT_STORIES));
        }
        return false;
      }
    }),
    ...profileStarGiftsButtonMenu({
      get store() {return tab.searchSuper.stargiftsStore;},
      get actions() {return tab.searchSuper.stargiftsActions;},
      verify: () => lastMediaTabType === 'gifts',
      peerId: tab.peerId
    })
  ];

  const btnMenu = ButtonMenuToggle({
    listenerSetter: tab.listenerSetter,
    direction: 'bottom-left',
    buttons: btnMenuButtons
  });
  updateButtonMenuVisibility = createButtonMenuVisibility(btnMenu, btnMenuButtons, () => hideButtonMenu);
  transitionFirstItem.element.append(editBtn);

  const transitionSharedMedia = makeTransitionItem(i18n('PeerInfo.SharedMedia'));
  const sharedMediaTitle = transitionSharedMedia.title;
  const sharedMediaTransitionContainer = createTransitionContainer();
  transitionSharedMedia.subtitle.append(sharedMediaTransitionContainer);

  const c = [
    ['savedDialogs', 'SavedDialogsTabCount'],
    ['stories', 'StoriesCount'],
    ['members', 'Members'],
    ['media', 'MediaFiles'],
    ['gifts', 'StarGiftsCount'],
    ['saved', 'SavedMessagesCount'],
    ['files', 'Files'],
    ['links', 'Links'],
    ['music', 'MusicFiles'],
    ['voice', 'Voice'],
    ['groups', 'CommonGroups'],
    ['similar', 'SimilarChannelsCount']
  ];

  const subtitles = new Map();
  sharedMediaTransitionContainer.append(...c.map(([type]) => {
    const element = document.createElement('div');
    element.classList.add('transition-item');
    if(type === 'media') {
      element.append(mediaSubtitle);
    } else {
      const subtitle = new I18n.IntlElement({key: 'Loading'});
      subtitles.set(type, subtitle);
      element.append(subtitle.element);
    }
    return element;
  }));

  transitionContainer.append(...[
    transitionFirstItem,
    transitionSharedMedia
  ].map(({element}) => element));

  tab.header.append(transitionContainer, btnMenu);

  // * body
  const HEADER_HEIGHT = 56;
  const ADDITIONAL_OFFSET = 16;
  const OFFSET = HEADER_HEIGHT + ADDITIONAL_OFFSET;
  const BODY_PADDING = 16;

  const cb = tab.scrollable.onAdditionalScroll;
  tab.scrollable.onAdditionalScroll = () => {
    cb?.();
    const isSingle = tab.searchSuper.navScrollableContainer.classList.contains('is-single');
    const rect = (isSingle ? tab.searchSuper.container : tab.searchSuper.nav).getBoundingClientRect();
    if(!rect.width) return;
    const top = rect.top - 1;
    const isSharedMedia = top <= (OFFSET + BODY_PADDING);
    setIsSharedMedia(isSharedMedia);
    tab.searchSuper.updateScrollDateBadge(isSharedMedia);
  };

  const getTitleIndex = (isSharedMedia = transition.prevId() !== TitleIndex.Profile) => {
    let index = TitleIndex.Profile;
    if(isSharedMedia) {
      index = TitleIndex.Media;
    }
    return index;
  };

  let lastIsSharedMedia;
  const setIsSharedMedia = (isSharedMedia) => {
    if(lastIsSharedMedia === isSharedMedia) {
      return;
    }
    lastIsSharedMedia = isSharedMedia;
    animatedCloseIcon.classList.toggle('state-back', tab.isFirst || isSharedMedia);
    tab.searchSuper.container.classList.toggle('is-full-viewport', isSharedMedia);
    tab.header.classList.toggle('hide-border', isSharedMedia);
    transition(getTitleIndex(isSharedMedia));
    if(isSharedMedia) {
      tab.container.classList.add('header-filled');
    } else {
      tab.searchSuper.cleanScrollPositions();
    }
  };

  const transition = TransitionSlider({
    content: transitionContainer,
    type: 'slide-fade',
    transitionTime: 400,
    isHeavy: false
  });
  transition(tab.noProfile ? TitleIndex.Media : TitleIndex.Profile);

  const transitionSubtitle = TransitionSlider({
    content: sharedMediaTransitionContainer,
    type: 'slide-fade',
    transitionTime: 400,
    isHeavy: false
  });
  transitionSubtitle(0);

  attachClickEvent(tab.closeBtn, () => {
    if(transition.prevId() && !tab.noProfile) {
      tab.scrollable.scrollIntoViewNew({
        element: tab.scrollable.container.querySelector('.profile-content'),
        position: 'start'
      });
      lastIsSharedMedia = false;
      transition(TitleIndex.Profile);
      if(!tab.isFirst) {
        animatedCloseIcon.classList.remove('state-back');
        tab.container.classList.remove('header-filled');
      }
    } else {
      tab.slider.onCloseBtnClick();
    }
  }, {listenerSetter: tab.listenerSetter});

  attachClickEvent(editBtn, async() => {
    const {peerId, threadId} = tab;
    if(threadId && backend.model.peer.isForum(await backend.peers.get(peerId))) {
      tab.slider.createTab(AppEditTopicTab).open({peerId, threadId: tab.threadId});
    } else if(peerId.isAnyChat()) {
      openEditPeerModal({chatId: peerId.toChatId(), slider: tab.slider});
    } else if(backend.model.peer.isBot(await backend.peers.get(peerId))) {
      tab.slider.createTab(AppEditBotTab).open(peerId);
    } else {
      openEditContactModal({peerId});
    }
  }, {listenerSetter: tab.listenerSetter});

  tab.listenerSetter.own(backend.events.on(BACKEND_EVENTS.CONTACTS_UPDATE, (userId) => {
    if(tab.peerId === userId.toPeerId(false)) {
      toggleEditBtn();
    }
  }));
  tab.listenerSetter.own(backend.events.on(BACKEND_EVENTS.CHAT_UPDATE, (chatId) => {
    if(tab.peerId === chatId.toPeerId(true)) {
      toggleEditBtn();
    }
  }));
  tab.listenerSetter.own(backend.events.on(BACKEND_EVENTS.HISTORY_MULTIAPPEND, (message) => {
    renderNewMessage(message);
  }));
  tab.listenerSetter.own(backend.events.on(BACKEND_EVENTS.HISTORY_DELETE, ({peerId, msgs}) => {
    deleteDeletedMessages(peerId, msgs);
  }));

  tab.searchSuper = new AppSearchSuper({
    mediaTabs: [{
      name: 'SharedMedia.SavedDialogs',
      type: 'savedDialogs'
    }, {
      name: 'Stories',
      type: 'stories'
    }, {
      name: 'PeerMedia.Members',
      type: 'members'
    }, {
      inputFilter: SearchFilterKind.PHOTO_VIDEO,
      name: 'SharedMediaTab2',
      type: 'media'
    }, {
      name: 'SharedMedia.Gifts',
      type: 'gifts'
    }, {
      inputFilter: SearchFilterKind.EMPTY,
      name: 'SharedMedia.Saved',
      type: 'saved'
    }, {
      inputFilter: SearchFilterKind.DOCUMENT,
      name: 'SharedFilesTab2',
      type: 'files'
    }, {
      inputFilter: SearchFilterKind.URL,
      name: 'SharedLinksTab2',
      type: 'links'
    }, {
      inputFilter: SearchFilterKind.MUSIC,
      name: 'SharedMusicTab2',
      type: 'music'
    }, {
      inputFilter: SearchFilterKind.ROUND_VOICE,
      name: 'SharedVoiceTab2',
      type: 'voice'
    }, {
      name: 'ChatList.Filter.Groups',
      type: 'groups'
    }, {
      name: 'SimilarChannels',
      type: 'similar'
    }],
    scrollable: tab.scrollable,
    onChangeTab: (mediaTab) => {
      transitionSubtitle(c.findIndex((item) => item[0] === mediaTab.type));
      lastMediaTabType = mediaTab.type;
      const timeout = mediaTab.type === 'members' && liteMode.isAvailable('animations') ? 250 : 0;
      setTimeout(() => {
        btnAddMembers.classList.toggle('is-hidden', mediaTab.type !== 'members');
      }, timeout);
      updateButtonMenuVisibility();
    },
    onLengthChange: (type, length) => {
      if(['files', 'music', 'links', 'voice'].includes(type)) {
        activeProfileMount?.controller?.setSharedMediaCounters({[type]: length});
      }
      if(type === 'media') {
        return;
      }
      const item = c.find((item) => item[0] === type);
      if(!item) {
        return;
      }
      subtitles.get(type).compareAndUpdate({key: item[1], args: [length]});
    },
    onMediaCountersChange: (counters) => {
      mediaCounters = counters;
      if(!counters) {
        activeMediaInputFilter = SearchFilterKind.PHOTO_VIDEO;
        mediaFilters.photos = true;
        mediaFilters.videos = true;
        mediaFilterCheckboxFields.photos.checked = true;
        mediaFilterCheckboxFields.videos.checked = true;
        if(!mediaSubtitle.childNodes.length) {
          mediaSubtitle.replaceChildren(i18n('Loading'));
        }
        return;
      }
      activeProfileMount?.controller?.setSharedMediaCounters({
        photos: counters.photos,
        videos: counters.videos,
        gifs: counters.gifs
      });
      updateMediaSubtitle();
    },
    onMediaFilterChange: (inputFilter) => {
      applyMediaInputFilter(inputFilter);
    },
    openSavedDialogsInner: !tab.isFirst,
    useMainProfileTab: true,
    slider: tab.slider,
    scrollOffset: OFFSET
  });

  let mainProfileTabTarget;
  let mainProfileTabChanging = false;

  const canSetMainProfileTab = () => {
    const mediaTab = mainProfileTabTarget;
    if(!mediaTab ||
      mainProfileTabChanging ||
      tab.threadId ||
      tab.searchSuper.getFirstVisibleMediaTab() === mediaTab) {
      return false;
    }
    let isEditableBroadcast = false;
    if(tab.peerId.isAnyChat()) {
      const chat = backend.peers.peek(tab.peerId);
      isEditableBroadcast = backend.model.peer.isChannel(chat) &&
        !backend.model.peer.isForbidden(chat) &&
        backend.model.peer.isBroadcast(chat) &&
        backend.model.peer.hasRights(chat, ChatRight.CHANGE_INFO);
    }
    return canSetMainProfileTabForMediaType(mediaTab.type, {
      isSelf: tab.peerId === backend.session.peekMyId(),
      isSavedMessages: tab.noProfile && tab.peerId === backend.session.peekMyId(),
      isEditableBroadcast
    });
  };

  const setMainProfileTab = async() => {
    const mediaTab = mainProfileTabTarget;
    const profileTab = mediaTab && getProfileTabForMediaType(mediaTab.type);
    const mediaType = getMediaTypeForProfileTab(profileTab);
    if(!profileTab || !mediaType || mainProfileTabChanging) {
      return;
    }
    const peerId = tab.peerId;
    const previousType = tab.searchSuper.mainMediaTabType;
    const middleware = tab.searchSuper.middleware.get();
    mainProfileTabChanging = true;
    tab.searchSuper.setMainMediaTab(mediaType);
    try {
      const result = await backend.profile.setMainTab(peerId, profileTab);
      if(!middleware()) {
        return;
      }
      if(result) {
        toastNew({langPackKey: 'ProfileTab.OrderChanged'});
      } else {
        tab.searchSuper.setMainMediaTab(previousType);
        toastNew({langPackKey: 'Error.AnError'});
      }
    } catch{
      if(middleware()) {
        tab.searchSuper.setMainMediaTab(previousType);
        toastNew({langPackKey: 'Error.AnError'});
      }
    } finally {
      mainProfileTabChanging = false;
    }
  };

  createContextMenu({
    listenTo: tab.searchSuper.nav,
    findElement: (e) => {
      const target = findUpClassName(e.target, 'menu-horizontal-div-item');
      return target?.parentElement === tab.searchSuper.nav ? target : undefined;
    },
    onOpen: (_, target) => {
      const index = Array.from(tab.searchSuper.nav.children).indexOf(target);
      mainProfileTabTarget = tab.searchSuper.mediaTabs[index];
    },
    onClose: () => {
      mainProfileTabTarget = undefined;
    },
    buttons: [{
      icon: 'pin',
      text: 'ProfileTab.SetAsMain',
      onClick: () => void setMainProfileTab(),
      verify: canSetMainProfileTab
    }],
    listenerSetter: tab.listenerSetter,
    middleware: tab.middlewareHelper.get()
  });

  tab.searchSuper.scrollStartCallback = () => {
    setIsSharedMedia(true);
  };

  if(tab.noProfile) {
    tab.scrollable.append(tab.searchSuper.container);
  }

  const btnAddMembers = ButtonCorner({icon: 'addmember_filled'});
  tab.content.append(btnAddMembers);
  attachClickEvent(btnAddMembers, () => {
    addChatUsers({
      peerId: tab.peerId,
      slider: tab.slider
    });
  }, {listenerSetter: tab.listenerSetter});

  tab._impl = {
    setQuery,
    fillProfileElements,
    loadSidebarMedia,
    setSearchTab,
    setLoadMutex
  };
}
