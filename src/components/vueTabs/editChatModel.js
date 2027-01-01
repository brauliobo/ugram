import {createRestrictionPermissionFields} from '@components/vueTabs/userPermissionsModel';
import backend from '@backend';
import {ChatReactionsKind, ChatRight, EmojiStatusKind, PeerFullKind} from '@backend/model';

const WELCOME_PREVIEW_MAX_LENGTH = 16;

function computeWelcomeMessagePreview(chatFull, guardBotTitle) {
  const raw = typeof chatFull?.welcome_message === 'string' ?
    chatFull.welcome_message :
    chatFull?.welcome_message?.message;
  const text = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  if(text) {
    return text.length > WELCOME_PREVIEW_MAX_LENGTH ?
      `${text.slice(0, WELCOME_PREVIEW_MAX_LENGTH)}…` :
      text;
  }
  return guardBotTitle || undefined;
}

function extractPeerColor(colorField) {
  return colorField && typeof colorField === 'object' ? colorField.color : colorField;
}

function channelFullHiddenPrehistory(chatFull) {
  return backend.model.peer.fullKind(chatFull) === PeerFullKind.CHANNEL && backend.model.peer.hasHiddenPrehistory(chatFull);
}

function getChannelLocation(chatFull) {
  const location = chatFull?.location;
  const details = backend.model.peer.channelLocationDetails(location);
  if(!backend.model.peer.isChannelLocation(location) || !details?.point) {
    return;
  }
  return {
    latitude: details.point.latitude,
    longitude: details.point.longitude,
    address: (details.address ?? '').trim()
  };
}

function getLocationDraft(address, latitude, longitude) {
  const nextAddress = address.trim();
  const hasValues = !!nextAddress || !!latitude.trim() || !!longitude.trim();
  if(!hasValues) {
    return {value: undefined, valid: true};
  }
  const nextLatitude = Number(latitude);
  const nextLongitude = Number(longitude);
  const valid = Number.isFinite(nextLatitude) && nextLatitude >= -90 && nextLatitude <= 90 &&
    Number.isFinite(nextLongitude) && nextLongitude >= -180 && nextLongitude <= 180;
  return {
    value: valid ? {latitude: nextLatitude, longitude: nextLongitude, address: nextAddress} : undefined,
    valid
  };
}

function locationsEqual(first, second) {
  if(!first || !second) {
    return !first && !second;
  }
  return first.latitude === second.latitude &&
    first.longitude === second.longitude &&
    first.address === second.address;
}

function computeReactionsLabel(chatFull) {
  const available = backend.model.peer.chatReactions(chatFull);
  const paidAvailable = backend.model.peer.isPaidReactionsAvailable(chatFull);
  const kind = available ? backend.model.reaction.chatReactionsKind(available) : undefined;
  if(kind === ChatReactionsKind.ALL) {
    return 'All';
  }
  if(kind === ChatReactionsKind.SOME) {
    const count = Array.isArray(available.reactions) ? available.reactions.length : 0;
    if(count > 0) {
      return String(count);
    }
    return paidAvailable ? '1' : 'Off';
  }
  if(kind === ChatReactionsKind.NONE) {
    return paidAvailable ? '1' : 'Off';
  }
  return paidAvailable ? '1' : 'Off';
}

function computePermissionsSummary(chat, isBroadcast) {
  if(!chat || isBroadcast) {
    return undefined;
  }
  const rights = backend.model.peer.defaultBannedRights(chat) || backend.model.input.chatBannedRights();
  const fields = createRestrictionPermissionFields({
    chat,
    rights,
    forChat: true
  }).filter((field) => !field.isParent);
  if(!fields.length) {
    return undefined;
  }
  const allowed = fields.filter((field) => field.checked).length;
  return `${allowed}/${fields.length}`;
}

function computeDirectMessagesState(chat, chatFull, linkedMonoforumChat) {
  const linkedPeerId = backend.model.peer.linkedMonoforumPeerId(chat);
  const disabled = backend.model.peer.isMonoforumDisabled(linkedMonoforumChat);
  const enabled = !!linkedPeerId && !disabled;
  const rawStars = Number(
    backend.model.peer.paidMessagesStars(linkedMonoforumChat) ??
    backend.model.peer.paidMessagesStars(chat) ??
    backend.model.peer.paidMessagesStars(chatFull) ??
    0
  );
  const stars = Number.isFinite(rawStars) && rawStars > 0 ? rawStars : 0;
  if(!enabled && stars <= 0) {
    return {enabled: false, stars: 0, label: 'Off'};
  }
  return {
    enabled: true,
    stars,
    label: stars > 0 ? `★ ${stars}` : 'On'
  };
}

async function resolveUploadPayload(upload) {
  if(!upload) {
    return undefined;
  }
  if(typeof upload === 'function') {
    return await upload();
  }
  if(typeof upload === 'object' && typeof upload.file === 'function') {
    const [file, video] = await Promise.all([
      upload.file(),
      typeof upload.video === 'function' ? upload.video() : undefined
    ]);
    return {
      file,
      video,
      videoStartTs: upload.videoStartTs
    };
  }
  return upload;
}

export function canSaveEditChat(snapshot) {
  if(!snapshot.chat || !snapshot.chatFull || snapshot.isSaving || !snapshot.title.trim()) {
    return false;
  }
  if(snapshot.locationValid === false) {
    return false;
  }
  return snapshot.title !== snapshot.chat.title ||
    snapshot.about !== (snapshot.chatFull.about || '') ||
    (!!snapshot.locationChanged && !!snapshot.canChangeLocation) ||
    !!snapshot.pendingPhotoChanged;
}

export function createEditChatController(options) {
  const listeners = new Set();
  let disposed = false;
  let isLoading = false;
  let isSaving = false;
  let status = 'loading';
  let chat;
  let chatFull;
  let title = '';
  let about = '';
  let affiliateJoin = false;
  let isBroadcastValue = false;
  let topics = false;
  let autotranslation = false;
  let signatures = false;
  let signatureProfiles = false;
  let chatHistory = false;
  let locationAddress = '';
  let locationLatitude = '';
  let locationLongitude = '';
  let savedLocation;
  let channelColor;
  let profileColor;
  let emojiStatus;
  let linkedChatTitle;
  let linkedMonoforumChat;
  let linkedCommunityTitle;
  let guardBotTitle;
  let inviteLinksCount;
  let pendingPhoto;
  let photoRemoved = false;
  let error;

  const getSnapshot = () => {
    const currentChat = chat;
    const channel = backend.model.peer.isChannel(currentChat) && !backend.model.peer.isForbidden(currentChat) ? currentChat : undefined;
    const isAdmin = !!currentChat && backend.model.peer.hasRights(currentChat, ChatRight.JUST_ADMIN);
    const isCreator = backend.model.peer.isCreator(currentChat);
    const isMonoforum = backend.model.peer.isMonoforum(channel);
    const canChangeInfo = !!currentChat && backend.model.peer.hasRights(currentChat, ChatRight.CHANGE_INFO);
    const canChangeType = !!currentChat && backend.model.peer.hasRights(currentChat, ChatRight.CHANGE_TYPE);
    const canManageInviteLinks = !!currentChat && backend.model.peer.hasRights(currentChat, ChatRight.INVITE_LINKS);
    const canDeleteChat = !!currentChat && backend.model.peer.hasRights(currentChat, ChatRight.DELETE_CHAT);
    const groups = !!currentChat && backend.supports('chats.groups');
    const canInviteUsers = groups && backend.model.peer.hasRights(currentChat, ChatRight.INVITE_USERS);
    const isForum = backend.model.peer.isForum(channel);
    const linkedDiscussionPeerId = backend.model.peer.linkedDiscussionPeerId(chatFull);
    const showTopics = !!currentChat &&
      backend.model.peer.hasRights(currentChat, ChatRight.TOGGLE_FORUM) &&
      !isBroadcastValue &&
      (isForum || ((backend.model.peer.reportedParticipantsCount(channel) || 0) > 0));
    const storedLocation = savedLocation;
    const locationDraft = getLocationDraft(locationAddress, locationLatitude, locationLongitude);
    const activeUsernames = currentChat ? backend.model.peer.activeUsernames(currentChat) : [];
    const isPublic = activeUsernames.length > 0;
    const showHistoryRow = !isBroadcastValue &&
      canChangeType &&
      !isPublic &&
      !storedLocation &&
      !linkedDiscussionPeerId &&
      !isForum &&
      !topics;
    const canChangeLocation = !!channel &&
      canChangeInfo &&
      !isBroadcastValue &&
      (!!storedLocation || backend.model.peer.canSetLocation(chatFull));
    const canEditPermissions = !isBroadcastValue && !!currentChat && backend.model.peer.hasRights(currentChat, ChatRight.CHANGE_PERMISSIONS);
    const canViewOrEditDiscussion = !!channel && (!!linkedDiscussionPeerId || (isBroadcastValue && canChangeInfo));
    const canEditDirectMessages = !!channel && isBroadcastValue && canChangeInfo;
    const canEditReactions = canChangeInfo;
    const canEditWelcomeMessages = !!currentChat && (channel ?
      (((isBroadcastValue && !backend.model.peer.isLeft(channel)) || backend.model.peer.isMegagroup(channel)) &&
        !isMonoforum &&
        (isCreator || backend.model.peer.hasAdminRight(channel, ChatRight.MANAGE_WELCOME_MESSAGES) || canChangeInfo)) :
      (isCreator || canChangeInfo));
    const canViewMembers = groups && backend.model.peer.hasRights(currentChat, ChatRight.VIEW_PARTICIPANTS);
    const canViewAdmins = groups && backend.supports('chats.admin') &&
      (!channel || isAdmin || isCreator || (!isBroadcastValue && canViewMembers));
    const canViewRecentActions = !!channel && (isAdmin || isCreator || backend.model.peer.hasRights(currentChat, ChatRight.JUST_ADMIN));
    const canViewKicked = !!channel && (isBroadcastValue || backend.model.peer.isMegagroup(channel)) && (isAdmin || isCreator);
    const canViewAffiliates = affiliateJoin && !!channel &&
      isBroadcastValue &&
      !isMonoforum &&
      (backend.model.peer.hasRights(currentChat, ChatRight.POST_MESSAGES) || canChangeInfo);
    const canViewStats = !!channel && !isMonoforum && backend.model.peer.canViewStats(chatFull);
    const canViewBoosts = !!channel &&
      !isMonoforum &&
      (isBroadcastValue || backend.model.peer.isMegagroup(channel)) &&
      (isAdmin || isCreator || canViewStats);
    const boostsLevel = Number(channel?.level || 0) || 0;
    const linkedCommunityId = backend.model.peer.linkedCommunityId(currentChat);
    const canManageCommunity = !!channel &&
      (isBroadcastValue || backend.model.peer.isMegagroup(channel)) &&
      !isMonoforum &&
      isCreator;
    const canEditStickers = !!channel && backend.model.peer.canSetStickers(chatFull);
    const hasServerPhoto = !photoRemoved && backend.model.peer.isPhotoSet(currentChat?.photo);
    const hasPhoto = pendingPhoto ? !pendingPhoto.deleted : hasServerPhoto;
    const fallbackColorIndex = currentChat ? backend.model.peer.defaultColorIndex(currentChat) : 0;
    const effectiveColorIndex = channelColor !== undefined ?
      channelColor :
      fallbackColorIndex;
    const effectiveProfileColorIndex = profileColor !== undefined ?
      profileColor :
      fallbackColorIndex;

    return {
      status,
      isLoading,
      isSaving,
      chatId: options.payload.chatId,
      chat: currentChat,
      chatFull,
      title,
      about,
      isBroadcast: isBroadcastValue,
      isChannel: !!channel,
      isCreator,
      isForum,
      isMonoforum,
      isPublic,
      chatTypeLabel: isPublic ? 'Public' : 'Private',
      linkedChatId: linkedDiscussionPeerId?.toChatId(),
      linkedChatTitle,
      linkedCommunityId,
      linkedCommunityTitle,
      directMessagesState: computeDirectMessagesState(currentChat, chatFull, linkedMonoforumChat),
      reactionsLabel: computeReactionsLabel(chatFull),
      welcomeMessagePreview: computeWelcomeMessagePreview(chatFull, guardBotTitle),
      permissionsSummary: computePermissionsSummary(currentChat, isBroadcastValue),
      inviteLinksCount,
      adminsCount: backend.model.peer.adminsCount(chatFull),
      membersCount: backend.model.peer.reportedParticipantsCount(chatFull) ?? backend.model.peer.reportedParticipantsCount(currentChat),
      kickedCount: backend.model.peer.removedCount(chatFull),
      requestsCount: backend.model.peer.joinRequests(chatFull)?.count,
      boostsLevel,
      stickersTitle: chatFull?.stickerset?.title,
      canChangeInfo,
      canChangeType,
      canManageInviteLinks,
      canDeleteChat,
      canInviteUsers,
      canEditPermissions,
      canViewOrEditDiscussion,
      canEditDirectMessages,
      canEditReactions,
      canEditWelcomeMessages,
      canViewAdmins,
      canViewMembers,
      canViewRecentActions,
      canViewKicked,
      canViewAffiliates,
      canViewStats,
      canViewBoosts,
      canManageCommunity,
      canEditStickers,
      isAdmin,
      showHistoryRow,
      showTopics,
      canChangeLocation,
      canChangeAppearance: !!channel && canChangeInfo,
      channelColor,
      profileColor,
      channelColorPeer: currentChat,
      effectiveColorIndex,
      effectiveProfileColorIndex,
      emojiStatus,
      hasEmojiStatus: !!emojiStatus && backend.model.peer.emojiStatusKind(emojiStatus) !== EmojiStatusKind.EMPTY,
      hasPhoto,
      pendingPhotoPreviewUrl: pendingPhoto && !pendingPhoto.deleted ? (pendingPhoto.previewUrl || '') : '',
      pendingPhotoDeleted: !!pendingPhoto?.deleted,
      pendingPhotoChanged: !!pendingPhoto,
      locationAddress,
      locationLatitude,
      locationLongitude,
      locationValid: locationDraft.valid,
      locationChanged: !locationsEqual(locationDraft.value, storedLocation),
      hasLocation: !!storedLocation,
      topics,
      autotranslation,
      signatures,
      signatureProfiles,
      chatHistory,
      error
    };
  };

  const emit = () => {
    if(disposed) {
      return;
    }
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const updateFlags = () => {
    const channel = backend.model.peer.isChannel(chat) && !backend.model.peer.isForbidden(chat) ? chat : undefined;
    topics = backend.model.peer.isForum(channel);
    autotranslation = backend.model.peer.hasAutotranslation(channel);
    signatures = backend.model.peer.hasSignatures(channel);
    signatureProfiles = signatures && backend.model.peer.hasSignatureProfiles(channel);
    chatHistory = !!channel && !channelFullHiddenPrehistory(chatFull);
  };

  const runToggle = async(action, revert) => {
    try {
      await action();
      emit();
      return true;
    } catch(toggleError) {
      revert();
      options.onError?.(toggleError);
      emit();
      return false;
    }
  };

  return {
    getSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },
    async load() {
      if(disposed) {
        return false;
      }
      const alreadyReady = status === 'ready';
      if(!alreadyReady) {
        isLoading = true;
        status = 'loading';
        emit();
      }
      try {
        const [loadedChat, loadedFull] = await Promise.all([
          backend.peers.get(options.payload.chatId.toPeerId(true)),
          backend.profile.getFull({peerId: options.payload.chatId.toPeerId(true), fresh: true})
        ]);
        if(disposed) {
          return false;
        }
        chat = loadedChat;
        chatFull = loadedFull;
        isBroadcastValue = backend.model.peer.isBroadcastChannel(chat);
        title = chat.title;
        about = chatFull.about || '';
        channelColor = extractPeerColor(chat?.color);
        profileColor = extractPeerColor(backend.model.peer.profileColor(chat));
        emojiStatus = backend.model.peer.emojiStatus(chat);
        pendingPhoto = undefined;
        photoRemoved = false;
        linkedChatTitle = undefined;
        linkedMonoforumChat = undefined;
        linkedCommunityTitle = undefined;
        guardBotTitle = undefined;
        inviteLinksCount = undefined;

        const location = getChannelLocation(chatFull);
        savedLocation = location;
        locationAddress = location ? location.address : '';
        locationLatitude = location ? String(location.latitude) : '';
        locationLongitude = location ? String(location.longitude) : '';
        updateFlags();

        const extraRequests = [];
        if(isBroadcastValue && backend.supports('payments.stars')) {
          extraRequests.push(backend.session.getAvailability().then((availability) => {
            affiliateJoin = availability.affiliateJoin;
          }));
        }
        const linkedDiscussionPeerId = backend.model.peer.linkedDiscussionPeerId(chatFull);
        if(linkedDiscussionPeerId) {
          extraRequests.push(
            Promise.resolve(backend.peers.get(linkedDiscussionPeerId)).then((linkedChat) => {
              if(!disposed && linkedChat?.title) {
                linkedChatTitle = linkedChat.title;
              }
            })
          );
        }
        const monoforumPeerId = backend.model.peer.linkedMonoforumPeerId(chat);
        if(monoforumPeerId) {
          extraRequests.push(
            Promise.resolve(backend.peers.get(monoforumPeerId)).then((monoChat) => {
              if(!disposed && monoChat) {
                linkedMonoforumChat = monoChat;
              }
            })
          );
        }
        const linkedCommunityId = backend.model.peer.linkedCommunityId(chat);
        if(linkedCommunityId) {
          extraRequests.push(
            Promise.resolve(backend.peers.get(linkedCommunityId.toPeerId(true))).then((community) => {
              if(!disposed && community?.title) {
                linkedCommunityTitle = community.title;
              }
            })
          );
        }
        const guardBotPeerId = backend.model.peer.guardBotPeerId(chatFull);
        if(guardBotPeerId) {
          extraRequests.push(
            Promise.resolve(backend.peers.get(guardBotPeerId)).then((guardBot) => {
              if(!disposed && guardBot) {
                guardBotTitle = guardBot.username ? `@${guardBot.username}` : (backend.model.peer.firstName(guardBot) || undefined);
              }
            })
          );
        }
        const canInviteLinks = !!chat && backend.model.peer.hasRights(chat, ChatRight.INVITE_LINKS);
        if(canInviteLinks) {
          extraRequests.push(
            Promise.resolve(backend.invites.list({
              peerId: options.payload.chatId.toPeerId(true),
              limit: 1
            })).then((invites) => {
              if(!disposed && typeof invites?.count === 'number') {
                inviteLinksCount = invites.count;
              }
            })
          );
        }
        if(extraRequests.length) {
          await Promise.allSettled(extraRequests);
        }
        if(disposed) {
          return false;
        }

        isLoading = false;
        status = 'ready';
        emit();
        return true;
      } catch(nextError) {
        error = nextError;
        isLoading = false;
        if(!alreadyReady) {
          status = 'error';
        }
        options.onError?.(nextError);
        emit();
        return false;
      }
    },
    setTitle(value) {
      title = value;
      emit();
    },
    setAbout(value) {
      about = value;
      emit();
    },
    setLocationAddress(value) {
      locationAddress = value;
      emit();
    },
    setLocationLatitude(value) {
      locationLatitude = value;
      emit();
    },
    setLocationLongitude(value) {
      locationLongitude = value;
      emit();
    },
    clearLocation() {
      locationAddress = '';
      locationLatitude = '';
      locationLongitude = '';
      emit();
    },
    setPendingPhoto({upload, previewUrl}) {
      pendingPhoto = {upload, previewUrl: previewUrl || '', deleted: false};
      emit();
    },
    setPendingPhotoDelete() {
      pendingPhoto = {deleted: true};
      emit();
    },
    clearPendingPhoto() {
      pendingPhoto = undefined;
      emit();
    },
    async uploadPhoto(inputFile) {
      if(disposed) {
        return false;
      }
      try {
        const resolved = await resolveUploadPayload(inputFile);
        await backend.chats.editPhoto(options.payload.chatId.toPeerId(true), resolved);
        if(disposed) {
          return false;
        }
        photoRemoved = false;
        pendingPhoto = undefined;
        emit();
        return true;
      } catch(nextError) {
        options.onError?.(nextError);
        emit();
        return false;
      }
    },
    async deletePhoto() {
      if(disposed) {
        return false;
      }
      try {
        await backend.chats.editPhoto(options.payload.chatId.toPeerId(true));
        if(disposed) {
          return false;
        }
        photoRemoved = true;
        pendingPhoto = undefined;
        emit();
        return true;
      } catch(nextError) {
        options.onError?.(nextError);
        emit();
        return false;
      }
    },
    async updatePeerColor(value, forProfile = false) {
      const nextColor = value === '' || value === undefined ? undefined : Number(value);
      if(nextColor !== undefined && (!Number.isInteger(nextColor) || nextColor < 0 || nextColor > 6)) {
        return false;
      }
      const previous = forProfile ? profileColor : channelColor;
      if(forProfile) {
        profileColor = nextColor;
      } else {
        channelColor = nextColor;
      }
      emit();
      const params = forProfile ? {color: nextColor, forProfile: true} : {color: nextColor};
      return runToggle(
        () => Promise.resolve(backend.chats.setColor(options.payload.chatId.toPeerId(true), params)),
        () => {
          if(forProfile) {
            profileColor = previous;
          } else {
            channelColor = previous;
          }
        }
      );
    },
    updateChannelColor(value) {
      return this.updatePeerColor(value, false);
    },
    updateProfileColor(value) {
      return this.updatePeerColor(value, true);
    },
    async updateEmojiStatus(value) {
      const previous = emojiStatus;
      emojiStatus = value && backend.model.peer.emojiStatusKind(value) === EmojiStatusKind.EMPTY ? undefined : value;
      emit();
      return runToggle(
        () => backend.profile.setEmojiStatus({peerId: options.payload.chatId.toPeerId(true), emojiStatus: value}),
        () => emojiStatus = previous
      );
    },
    async save() {
      const snapshot = getSnapshot();
      if(!canSaveEditChat(snapshot)) {
        return false;
      }
      isSaving = true;
      emit();
      try {
        const saves = [];
        if(title !== snapshot.chat.title) {
          saves.push(Promise.resolve(backend.chats.editTitle(options.payload.chatId.toPeerId(true), title)));
        }
        if(about !== (snapshot.chatFull.about || '')) {
          saves.push(Promise.resolve(backend.chats.editAbout(options.payload.chatId.toPeerId(true), about)));
        }
        const locationDraft = getLocationDraft(locationAddress, locationLatitude, locationLongitude);
        if(snapshot.locationChanged && snapshot.canChangeLocation) {
          saves.push(Promise.resolve(backend.chats.editLocation(options.payload.chatId.toPeerId(true), locationDraft.value)));
        }
        if(pendingPhoto) {
          if(pendingPhoto.deleted) {
            saves.push(Promise.resolve(backend.chats.editPhoto(options.payload.chatId.toPeerId(true))));
          } else {
            const resolved = await resolveUploadPayload(pendingPhoto.upload);
            saves.push(Promise.resolve(backend.chats.editPhoto(options.payload.chatId.toPeerId(true), resolved)));
          }
        }
        await Promise.all(saves);
        if(snapshot.locationChanged && snapshot.canChangeLocation) {
          savedLocation = locationDraft.value;
        }
        if(pendingPhoto) {
          photoRemoved = !!pendingPhoto.deleted;
          pendingPhoto = undefined;
        }
        isSaving = false;
        emit();
        return true;
      } catch(nextError) {
        isSaving = false;
        options.onError?.(nextError);
        emit();
        return false;
      }
    },
    async toggleTopics(enabled) {
      const previous = topics;
      topics = enabled;
      emit();
      return runToggle(
        () => Promise.resolve(backend.forums.setEnabled(options.payload.chatId.toPeerId(true), enabled)),
        () => topics = previous
      );
    },
    async toggleAutotranslation(enabled) {
      const previous = autotranslation;
      autotranslation = enabled;
      emit();
      return runToggle(
        () => Promise.resolve(backend.chats.setAutotranslation(options.payload.chatId.toPeerId(true), enabled)),
        () => autotranslation = previous
      );
    },
    async toggleSignatures(enabled, profiles) {
      const previous = [signatures, signatureProfiles];
      signatures = enabled;
      signatureProfiles = profiles;
      emit();
      return runToggle(
        () => Promise.resolve(backend.chats.setSignatures({peerId: options.payload.chatId.toPeerId(true), enabled, showProfiles: profiles})),
        () => {
          signatures = previous[0];
          signatureProfiles = previous[1];
        }
      );
    },
    async toggleChatHistory(enabled) {
      const previous = chatHistory;
      chatHistory = enabled;
      emit();
      return runToggle(
        () => Promise.resolve(backend.chats.setPreHistoryHidden(options.payload.chatId.toPeerId(true), !enabled)),
        () => chatHistory = previous
      );
    },
    dispose() {
      disposed = true;
      listeners.clear();
    }
  };
}
