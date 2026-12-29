import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import {canSaveEditChat, createEditChatController} from '@components/vueTabs/editChatModel';
import {communitiesStore as defaultCommunitiesStore} from '@stores/communities';

const MAX_TITLE_LENGTH = 255;

function createDefaultManagers() {
  const access = createManagerAccess();
  return {
    appAccountManager: access.get('appAccountManager'),
    appChatInvitesManager: access.get('appChatInvitesManager'),
    appChatsManager: access.get('appChatsManager'),
    appEmojiManager: access.get('appEmojiManager'),
    appStickersManager: access.get('appStickersManager'),
    appProfileManager: access.get('appProfileManager'),
    appUsersManager: access.get('appUsersManager')
  };
}

function defaultNotify(langPackKey, langPackArguments) {
  void import('@components/toast').then(({toastNew}) => toastNew({langPackKey, langPackArguments}));
}

export async function pickPeerPhoto({isForum, onSelected}) {
  const [{default: PopupElement}, {default: PopupAvatar}] = await Promise.all([
    import('@components/popups'),
    import('@components/popups/avatar')
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const popup = PopupElement.createPopup(PopupAvatar, {isForum});
  popup.open(canvas, (uploadFn) => {
    let previewUrl = '';
    try {
      previewUrl = canvas.toDataURL('image/jpeg', 0.9);
    } catch(_error) {
      previewUrl = '';
    }
    onSelected({upload: uploadFn, previewUrl});
  });
}

function formatChatTypeDisplay(raw, t) {
  if(raw.isBroadcast) {
    return t(raw.isPublic ? 'TypePublic' : 'TypePrivate');
  }
  return t(raw.isPublic ? 'TypePublicGroup' : 'TypePrivateGroup');
}

function formatDiscussionDisplay(raw, t) {
  if(raw.linkedChatTitle) {
    return raw.linkedChatTitle;
  }
  return raw.isBroadcast ? t('PeerInfo.Discussion.Add') : '';
}

function formatDirectMessagesDisplay(raw, t) {
  const dm = raw.directMessagesState;
  if(!dm || !dm.enabled) {
    return t('ChannelDirectMessages.Settings.Off');
  }
  return dm.stars > 0 ? dm.label : t('PrivacyAndSecurity.Item.On');
}

function formatReactionsDisplay(raw, t) {
  const label = raw.reactionsLabel;
  if(label === 'All') {
    return t('ReactionsAll');
  }
  if(label === 'Off') {
    return t('Off');
  }
  return label || t('Off');
}

function buildCoreActionRows(raw, t) {
  const rows = [];
  if(raw.canChangeType) {
    rows.push({
      id: 'chatType',
      action: 'chatType',
      testId: 'edit-peer-type',
      valueTestId: 'edit-peer-type-value',
      icon: 'lock',
      label: t(raw.isBroadcast ? 'ChannelType' : 'GroupType'),
      value: formatChatTypeDisplay(raw, t)
    });
  }
  if(raw.canViewOrEditDiscussion) {
    rows.push({
      id: 'discussion',
      action: 'discussion',
      testId: 'edit-peer-discussion',
      valueTestId: 'edit-peer-discussion-value',
      icon: raw.isBroadcast ? 'comments' : 'channel',
      label: t(raw.isBroadcast ? 'PeerInfo.Discussion' : 'DiscussionController.Group.Title'),
      value: formatDiscussionDisplay(raw, t)
    });
  }
  if(raw.canEditDirectMessages) {
    rows.push({
      id: 'directMessages',
      action: 'directMessages',
      testId: 'edit-peer-direct-messages',
      valueTestId: 'edit-peer-direct-messages-value',
      icon: 'message',
      label: t('ChannelDirectMessages.Manage'),
      value: formatDirectMessagesDisplay(raw, t)
    });
  }
  if(raw.showHistoryRow) {
    rows.push({
      id: 'history',
      action: 'history',
      testId: 'edit-peer-history',
      valueTestId: 'edit-peer-history-value',
      icon: 'comments',
      label: t('ChatHistory'),
      value: t(raw.chatHistory ? 'Community.Visible' : 'Community.Hidden')
    });
  }
  return rows;
}

function buildManagementRows(raw, t) {
  const rows = [];
  if(raw.canEditReactions) {
    rows.push({
      id: 'reactions',
      action: 'reactions',
      testId: 'edit-peer-reactions',
      valueTestId: 'edit-peer-reactions-value',
      icon: 'reactions',
      label: t('Reactions'),
      value: formatReactionsDisplay(raw, t)
    });
  }
  if(raw.canEditWelcomeMessages) {
    rows.push({
      id: 'welcomeMessage',
      action: 'welcomeMessage',
      testId: 'edit-peer-welcome-message',
      valueTestId: 'edit-peer-welcome-message-value',
      icon: 'hand',
      label: t('EditPeer.WelcomeMessage'),
      value: raw.welcomeMessagePreview || t('Off')
    });
  }
  if(raw.canEditPermissions) {
    rows.push({
      id: 'permissions',
      action: 'permissions',
      testId: 'edit-peer-permissions',
      valueTestId: 'edit-peer-permissions-value',
      icon: 'permissions',
      label: t('ChannelPermissions'),
      value: raw.permissionsSummary || ''
    });
  }
  if(raw.canManageInviteLinks) {
    rows.push({
      id: 'inviteLinks',
      action: 'inviteLinks',
      testId: 'edit-peer-invite-links',
      valueTestId: 'edit-peer-invite-links-value',
      icon: 'link',
      label: t('InviteLinks'),
      value: raw.inviteLinksCount > 0 ? String(raw.inviteLinksCount) : ''
    });
  }
  if(raw.canViewAdmins) {
    rows.push({
      id: 'administrators',
      action: 'administrators',
      testId: 'edit-peer-administrators',
      valueTestId: 'edit-peer-admins-value',
      icon: 'admin',
      label: t('PeerInfo.Administrators'),
      value: raw.adminsCount > 0 ? String(raw.adminsCount) : ''
    });
  }
  if(raw.canViewMembers) {
    rows.push({
      id: 'members',
      action: 'members',
      testId: 'edit-peer-members',
      valueTestId: 'edit-peer-members-value',
      icon: 'group',
      label: t(raw.isBroadcast ? 'PeerInfo.Subscribers' : 'GroupMembers'),
      value: raw.membersCount > 0 ? String(raw.membersCount) : ''
    });
  }
  if((raw.requestsCount || 0) > 0) {
    rows.push({
      id: 'requests',
      action: 'requests',
      testId: 'edit-peer-requests',
      valueTestId: 'edit-peer-requests-value',
      icon: 'adduser',
      label: t(raw.isBroadcast ? 'SubscribeRequests' : 'MemberRequests'),
      value: String(raw.requestsCount)
    });
  }
  if(raw.canViewKicked) {
    rows.push({
      id: 'removedUsers',
      action: 'removedUsers',
      testId: 'edit-peer-removed',
      valueTestId: 'edit-peer-kicked-value',
      icon: 'deleteuser',
      label: t('ChannelBlockedUsers'),
      value: raw.kickedCount > 0 ? String(raw.kickedCount) : ''
    });
  }
  if(raw.canViewRecentActions) {
    rows.push({
      id: 'recentActions',
      action: 'recentActions',
      testId: 'edit-peer-recent-actions',
      valueTestId: undefined,
      icon: 'recent',
      label: t('RecentActions'),
      value: ''
    });
  }
  if(raw.canViewStats) {
    rows.push({
      id: 'statistics',
      action: 'statistics',
      testId: 'edit-peer-statistics',
      valueTestId: undefined,
      icon: 'statistics',
      label: t('Statistics'),
      value: ''
    });
  }
  if(raw.canViewBoosts) {
    rows.push({
      id: 'boosts',
      action: 'boosts',
      testId: 'edit-peer-boosts',
      valueTestId: 'edit-peer-boosts-value',
      icon: 'boosts',
      label: t('Boosts'),
      value: raw.boostsLevel > 0 ? t('BoostsLevel', [raw.boostsLevel]) : ''
    });
  }
  if(raw.canViewAffiliates) {
    rows.push({
      id: 'affiliates',
      action: 'affiliates',
      testId: 'edit-peer-affiliates',
      valueTestId: undefined,
      icon: 'star',
      label: t('EditPeer.AffiliatePrograms'),
      value: ''
    });
  }
  if(raw.canEditStickers) {
    rows.push({
      id: 'stickers',
      action: 'stickers',
      testId: 'edit-peer-stickers',
      valueTestId: 'edit-peer-stickers-value',
      icon: 'stickers',
      label: t('GroupStickers'),
      value: raw.stickersTitle || ''
    });
  }
  return rows;
}

function buildBroadcastToggles(raw, t) {
  if(!raw.isBroadcast || !raw.canChangeInfo) {
    return [];
  }
  const rows = [
    {
      id: 'autotranslation',
      rowTestId: 'edit-peer-autotranslation-row',
      testId: 'edit-peer-autotranslation',
      icon: 'language',
      label: t('ChannelAutotranslation'),
      checked: raw.autotranslation
    },
    {
      id: 'signatures',
      rowTestId: 'edit-peer-signatures-row',
      testId: 'edit-peer-signatures',
      icon: 'edit',
      label: t('ChannelSignMessages'),
      checked: raw.signatures
    }
  ];
  if(raw.signatures) {
    rows.push({
      id: 'signatureProfiles',
      rowTestId: 'edit-peer-signature-profiles-row',
      testId: 'edit-peer-signature-profiles',
      icon: 'user',
      label: t('ChannelSignMessagesWithProfile'),
      checked: raw.signatureProfiles
    });
  }
  return rows;
}

function buildCommunityRow(raw, t, communitiesStore) {
  if(!raw.canManageCommunity) {
    return undefined;
  }
  if(raw.linkedCommunityId) {
    const storeCommunity = communitiesStore?.useCommunity?.(raw.linkedCommunityId)?.();
    const communityTitle = raw.linkedCommunityTitle || storeCommunity?.title || '';
    return {
      linked: true,
      communityId: raw.linkedCommunityId,
      action: 'community',
      testId: 'edit-peer-community',
      valueTestId: 'edit-peer-community-value',
      icon: 'group',
      label: communityTitle || t('Community.Title'),
      value: communityTitle ? t('Community.Title') : '',
      caption: ''
    };
  }
  return {
    linked: false,
    communityId: undefined,
    action: 'community',
    testId: 'edit-peer-community',
    valueTestId: undefined,
    icon: 'group',
    label: t(raw.isBroadcast ? 'Community.AddChannel' : 'Community.AddGroup'),
    value: '',
    caption: t(raw.isBroadcast ? 'Community.ChannelDescription' : 'Community.Description')
  };
}

export function createEditPeerModalController(options) {
  const managers = options.managers || createDefaultManagers();
  const i18nAdapter = options.i18nAdapter || createI18nAdapter();
  const communitiesStore = options.communitiesStore === undefined ? defaultCommunitiesStore : options.communitiesStore;
  const notify = options.notify || defaultNotify;
  const lifecycle = createAdapterLifecycle();
  const listeners = new Set();

  let appearanceOpen = false;
  let languageVersion = 0;
  let rawSnapshot;
  let activeBlobPreviewUrl = '';
  let revokePendingPreview;
  let activeTitleEmojiDropdown;
  let started = false;

  const t = (key, args) => {
    void languageVersion;
    return i18nAdapter.t(key, args);
  };

  const revokePreview = () => {
    if(revokePendingPreview) {
      revokePendingPreview();
      revokePendingPreview = undefined;
    }
    if(activeBlobPreviewUrl && activeBlobPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL?.(activeBlobPreviewUrl);
    }
    activeBlobPreviewUrl = '';
  };

  const closeTitleEmojiDropdown = () => {
    if(activeTitleEmojiDropdown) {
      activeTitleEmojiDropdown.hideAndDestroy?.();
      activeTitleEmojiDropdown = undefined;
    }
  };

  const handleError = (error) => {
    console.error('edit peer modal error', error);
    notify('Error.AnError');
  };

  const editChatController = createEditChatController({
    payload: {chatId: options.chatId},
    managers,
    onError: handleError
  });
  rawSnapshot = editChatController.getSnapshot();

  const buildSnapshot = () => {
    const raw = rawSnapshot;
    const peerId = options.chatId.toPeerId(true);
    const isDirty = canSaveEditChat(raw);
    const isValid = !!raw.title.trim() && raw.locationValid !== false;
    const coreRows = buildCoreActionRows(raw, t);
    const broadcastToggles = buildBroadcastToggles(raw, t);
    const managementRows = buildManagementRows(raw, t);
    const communityRow = buildCommunityRow(raw, t, communitiesStore);
    const hasCoreSettings = coreRows.length > 0 ||
      raw.showTopics ||
      (raw.isChannel && raw.canChangeAppearance) ||
      broadcastToggles.length > 0 ||
      raw.canChangeLocation;
    const colorIndex = ((Number(raw.effectiveColorIndex) % 7) + 7) % 7;

    return {
      ...raw,
      peerId,
      languageVersion,
      appearanceOpen,
      isDirty,
      isValid,
      titleInvalid: !raw.title.trim(),
      saveDisabled: raw.isLoading || raw.isSaving || !isValid,
      modalTitle: t(raw.isBroadcast ? 'EditChannel' : 'EditGroup'),
      titleLabel: t(raw.isBroadcast ? 'EnterChannelName' : 'CreateGroup.NameHolder'),
      appearancePeerName: raw.title || raw.chat?.title || '',
      appearancePillLabel: raw.title || raw.chat?.title || t('ChatAppearance'),
      appearancePillClass: `peer-accent-${colorIndex}`,
      deleteLabel: t(raw.isBroadcast ? 'ChannelDeleteMenu' : 'DeleteMegaMenu'),
      coreRows,
      broadcastToggles,
      hasCoreSettings,
      managementRows,
      hasManagementRows: managementRows.length > 0,
      communityRow
    };
  };

  let snapshot = buildSnapshot();

  const emit = () => {
    if(lifecycle.disposed) {
      return;
    }
    snapshot = buildSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const close = () => {
    closeTitleEmojiDropdown();
    options.onClose?.();
  };

  const navigateAndClose = (fn) => {
    close();
    void fn?.();
  };

  const insertTitleEmoji = (emoji, selectionStart, selectionEnd) => {
    const text = typeof emoji === 'string' ? emoji : (emoji?.emoji || '');
    if(!text || !rawSnapshot.canChangeInfo) {
      return;
    }
    const current = rawSnapshot.title || '';
    const start = typeof selectionStart === 'number' ? selectionStart : current.length;
    const end = typeof selectionEnd === 'number' ? selectionEnd : start;
    const next = `${current.slice(0, start)}${text}${current.slice(end)}`.slice(0, MAX_TITLE_LENGTH);
    editChatController.setTitle(next);
  };

  const runRowAction = (action) => {
    const nav = options.navigation;
    const chatId = options.chatId;
    switch(action) {
      case 'chatType':
        if(rawSnapshot.chatFull) {
          navigateAndClose(() => nav?.openChatType?.(chatId, rawSnapshot.chatFull));
        }
        break;
      case 'discussion':
        navigateAndClose(() => nav?.openDiscussion?.(chatId, rawSnapshot.linkedChatId));
        break;
      case 'directMessages':
        if(rawSnapshot.chat) {
          navigateAndClose(() => nav?.openDirectMessages?.(rawSnapshot.chat));
        }
        break;
      case 'history':
        void editChatController.toggleChatHistory(!rawSnapshot.chatHistory);
        break;
      case 'reactions':
        navigateAndClose(() => nav?.openReactions?.(chatId));
        break;
      case 'welcomeMessage':
        navigateAndClose(() => nav?.openWelcomeMessage?.(chatId, {
          chat: rawSnapshot.chat,
          chatFull: rawSnapshot.chatFull,
          isBroadcast: rawSnapshot.isBroadcast
        }));
        break;
      case 'permissions':
        navigateAndClose(() => nav?.openPermissions?.(chatId));
        break;
      case 'inviteLinks':
        navigateAndClose(() => nav?.openInviteLinks?.(chatId));
        break;
      case 'administrators':
        navigateAndClose(() => nav?.openAdministrators?.(chatId));
        break;
      case 'members':
        navigateAndClose(() => nav?.openMembers?.(chatId));
        break;
      case 'requests':
        navigateAndClose(() => nav?.openRequests?.(chatId));
        break;
      case 'removedUsers':
        navigateAndClose(() => nav?.openRemovedUsers?.(chatId));
        break;
      case 'recentActions':
        navigateAndClose(() => nav?.openRecentActions?.(chatId, rawSnapshot.isBroadcast));
        break;
      case 'statistics':
        navigateAndClose(() => nav?.openStatistics?.(chatId));
        break;
      case 'boosts':
        navigateAndClose(() => nav?.openBoosts?.(chatId));
        break;
      case 'affiliates':
        navigateAndClose(() => nav?.openAffiliates?.(chatId));
        break;
      case 'stickers':
        navigateAndClose(() => nav?.openStickers?.(chatId));
        break;
      case 'community':
        if(rawSnapshot.linkedCommunityId) {
          navigateAndClose(() => nav?.openEditCommunity?.(rawSnapshot.linkedCommunityId));
        } else {
          navigateAndClose(() => nav?.openAddToCommunity?.(chatId));
        }
        break;
    }
  };

  return {
    t,
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
    async load(focusTitle) {
      if(!started) {
        started = true;
        i18nAdapter.subscribe(() => {
          languageVersion++;
          emit();
        }, lifecycle);
        lifecycle.onDispose(editChatController.subscribe((nextRaw) => {
          rawSnapshot = nextRaw;
          emit();
        }));
        if(communitiesStore?.subscribe) {
          lifecycle.onDispose(communitiesStore.subscribe(() => {
            if(rawSnapshot.linkedCommunityId) {
              emit();
            }
          }));
        }
      }
      const ok = await editChatController.load();
      if(ok && !lifecycle.disposed && rawSnapshot.canChangeInfo) {
        await focusTitle?.();
      }
      return ok;
    },
    close,
    setTitle(value) {
      editChatController.setTitle(value);
    },
    setAbout(value) {
      editChatController.setAbout(value);
    },
    insertTitleEmoji,
    async openTitleEmoji(anchorElement, inputElement) {
      if(!rawSnapshot.canChangeInfo) {
        return;
      }
      const handleSelect = (emoji) => {
        const start = inputElement?.selectionStart;
        const end = inputElement?.selectionEnd;
        insertTitleEmoji(emoji, start, end);
        inputElement?.focus?.();
      };
      if(options.openTitleEmoji) {
        options.openTitleEmoji({anchorElement, onSelect: handleSelect});
        return;
      }
      if(activeTitleEmojiDropdown) {
        closeTitleEmojiDropdown();
        return;
      }
      const [
        {EmoticonsDropdown},
        {default: EmojiTab},
        {getOverlayRoot},
        {default: cloneDOMRect}
      ] = await Promise.all([
        import('@components/emoticonsDropdown'),
        import('@components/emoticonsDropdown/tabs/emoji'),
        import('@helpers/appWindow'),
        import('@helpers/dom/cloneDOMRect')
      ]);
      if(lifecycle.disposed || !anchorElement) {
        return;
      }
      const emojiTab = new EmojiTab({
        managers,
        noPacks: true,
        noSearchGroups: true,
        onClick: (emoji) => {
          handleSelect(emoji);
          dropdown.toggle(false);
        }
      });
      const dropdown = new EmoticonsDropdown({
        tabsToRender: [emojiTab],
        customParentElement: getOverlayRoot,
        suppressOutClick: true,
        getOpenPosition: () => {
          const rect = anchorElement.getBoundingClientRect();
          const cloned = cloneDOMRect(rect);
          cloned.left = rect.left + rect.width / 2;
          cloned.top = rect.bottom;
          return cloned;
        }
      });
      activeTitleEmojiDropdown = dropdown;
      dropdown.addEventListener('closed', () => {
        if(activeTitleEmojiDropdown === dropdown) {
          activeTitleEmojiDropdown = undefined;
        }
        dropdown.hideAndDestroy?.();
      });
      dropdown.toggle(true);
    },
    setLocationAddress(value) {
      editChatController.setLocationAddress(value);
    },
    setLocationLatitude(value) {
      editChatController.setLocationLatitude(value);
    },
    setLocationLongitude(value) {
      editChatController.setLocationLongitude(value);
    },
    clearLocation() {
      editChatController.clearLocation();
    },
    pickPhoto() {
      if(!rawSnapshot.canChangeInfo) {
        return;
      }
      const picker = options.pickPhoto || pickPeerPhoto;
      void picker({
        isForum: rawSnapshot.isForum,
        onSelected: ({upload, previewUrl, revoke}) => {
          if(lifecycle.disposed) {
            revoke?.();
            if(previewUrl && previewUrl.startsWith('blob:')) {
              URL.revokeObjectURL?.(previewUrl);
            }
            return;
          }
          revokePreview();
          activeBlobPreviewUrl = previewUrl && previewUrl.startsWith('blob:') ? previewUrl : '';
          revokePendingPreview = revoke;
          editChatController.setPendingPhoto({upload, previewUrl});
        }
      });
    },
    removePhoto() {
      if(!rawSnapshot.canChangeInfo) {
        return;
      }
      revokePreview();
      editChatController.setPendingPhotoDelete();
    },
    toggleAppearance() {
      appearanceOpen = !appearanceOpen;
      emit();
    },
    updateChannelColor(color) {
      return editChatController.updateChannelColor(color);
    },
    updateProfileColor(color) {
      return editChatController.updateProfileColor(color);
    },
    async pickEmojiStatus(anchorElement) {
      if(options.openEmojiStatus) {
        options.openEmojiStatus({
          anchorElement,
          peerId: snapshot.peerId,
          onUpdate: (emojiStatus) => editChatController.updateEmojiStatus(emojiStatus)
        });
        return;
      }
      const {openEmojiStatusPicker} = await import('@components/sidebarLeft/emojiStatusPicker');
      if(lifecycle.disposed) {
        return;
      }
      openEmojiStatusPicker({
        managers,
        anchorElement,
        onUpdate: (emojiStatus) => editChatController.updateEmojiStatus(emojiStatus),
        peerId: snapshot.peerId
      });
    },
    toggleTopics(value) {
      return editChatController.toggleTopics(value);
    },
    toggleAutotranslation(value) {
      return editChatController.toggleAutotranslation(value);
    },
    toggleSignatures(value) {
      return editChatController.toggleSignatures(value, value ? rawSnapshot.signatureProfiles : false);
    },
    toggleSignatureProfiles(value) {
      return editChatController.toggleSignatures(rawSnapshot.signatures, value);
    },
    runToggle(id, value) {
      if(id === 'autotranslation') {
        return editChatController.toggleAutotranslation(value);
      }
      if(id === 'signatures') {
        return editChatController.toggleSignatures(value, value ? rawSnapshot.signatureProfiles : false);
      }
      if(id === 'signatureProfiles') {
        return editChatController.toggleSignatures(rawSnapshot.signatures, value);
      }
      return undefined;
    },
    runRowAction,
    deletePeer() {
      options.onDelete?.({chatId: options.chatId, close});
    },
    async save(focusTitle) {
      if(snapshot.saveDisabled) {
        if(!rawSnapshot.title.trim()) {
          await focusTitle?.();
        }
        return false;
      }
      if(!snapshot.isDirty) {
        close();
        return true;
      }
      const saved = await editChatController.save();
      if(saved && !lifecycle.disposed) {
        revokePreview();
        close();
      }
      return saved;
    },
    handleKeydown(event, focusTitle) {
      if(event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
      } else if(event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        void this.save(focusTitle);
      }
    },
    dispose() {
      closeTitleEmojiDropdown();
      revokePreview();
      editChatController.dispose();
      lifecycle.dispose();
      listeners.clear();
    }
  };
}
