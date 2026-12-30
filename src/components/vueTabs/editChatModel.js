import hasRights from '@appManagers/utils/chats/hasRights';
import getLinkedCommunityId from '@appManagers/utils/communities/getLinkedCommunityId';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import {getPeerColorIndexById} from '@appManagers/utils/peers/getPeerColorById';
import {createRestrictionPermissionFields} from '@components/vueTabs/userPermissionsModel';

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
  return chatFull?._ === 'channelFull' && !!chatFull.pFlags?.hidden_prehistory;
}

function getChannelLocation(chatFull) {
  const location = chatFull?.location;
  const geoPoint = location?.geo_point;
  if(location?._ !== 'channelLocation' || !geoPoint) {
    return;
  }
  return {
    latitude: geoPoint.lat,
    longitude: geoPoint.long,
    address: (location.address ?? '').trim()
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

function toChannelLocation(location) {
  if(!location) {
    return;
  }
  return {
    _: 'channelLocation',
    geo_point: {
      _: 'geoPoint',
      lat: location.latitude,
      long: location.longitude
    },
    address: location.address
  };
}

function computeReactionsLabel(chatFull) {
  const available = chatFull?.available_reactions;
  const paidAvailable = !!chatFull?.pFlags?.paid_reactions_available;
  if(available?._ === 'chatReactionsAll') {
    return 'All';
  }
  if(available?._ === 'chatReactionsSome') {
    const count = Array.isArray(available.reactions) ? available.reactions.length : 0;
    if(count > 0) {
      return String(count);
    }
    return paidAvailable ? '1' : 'Off';
  }
  if(available?._ === 'chatReactionsNone') {
    return paidAvailable ? '1' : 'Off';
  }
  return paidAvailable ? '1' : 'Off';
}

function computePermissionsSummary(chat, isBroadcast) {
  if(!chat || isBroadcast) {
    return undefined;
  }
  const rights = chat.default_banned_rights || {_: 'chatBannedRights', pFlags: {}};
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
  const linkedId = chat?.linked_monoforum_id || chatFull?.linked_monoforum_id;
  const disabled = !!linkedMonoforumChat?.pFlags?.monoforum_disabled;
  const enabled = !!linkedId && !disabled;
  const rawStars = Number(
    linkedMonoforumChat?.send_paid_messages_stars ??
    chat?.send_paid_messages_stars ??
    chatFull?.send_paid_messages_stars ??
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
  let isBroadcastValue = false;
  let topics = false;
  let autotranslation = false;
  let signatures = false;
  let signatureProfiles = false;
  let chatHistory = false;
  let locationAddress = '';
  let locationLatitude = '';
  let locationLongitude = '';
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
    const channel = currentChat?._ === 'channel' ? currentChat : undefined;
    const isAdmin = !!currentChat && hasRights(currentChat, 'just_admin');
    const isCreator = !!currentChat?.pFlags?.creator;
    const isMonoforum = !!channel?.pFlags?.monoforum;
    const canChangeInfo = !!currentChat && hasRights(currentChat, 'change_info');
    const canChangeType = !!currentChat && hasRights(currentChat, 'change_type');
    const canManageInviteLinks = !!currentChat && hasRights(currentChat, 'invite_links');
    const canDeleteChat = !!currentChat && hasRights(currentChat, 'delete_chat');
    const canInviteUsers = !!currentChat && hasRights(currentChat, 'invite_users');
    const isForum = !!channel?.pFlags?.forum;
    const showTopics = !!currentChat &&
      hasRights(currentChat, 'toggle_forum') &&
      !isBroadcastValue &&
      (isForum || ((channel?.participants_count || 0) > 0));
    const storedLocation = getChannelLocation(chatFull);
    const locationDraft = getLocationDraft(locationAddress, locationLatitude, locationLongitude);
    const activeUsernames = currentChat ? getPeerActiveUsernames(currentChat) : [];
    const isPublic = activeUsernames.length > 0;
    const showHistoryRow = !isBroadcastValue &&
      canChangeType &&
      !isPublic &&
      !storedLocation &&
      !chatFull?.linked_chat_id &&
      !isForum &&
      !topics;
    const canChangeLocation = !!channel &&
      canChangeInfo &&
      !isBroadcastValue &&
      (!!storedLocation || !!chatFull?.pFlags?.can_set_location);
    const canEditPermissions = !isBroadcastValue && !!currentChat && hasRights(currentChat, 'change_permissions');
    const canViewOrEditDiscussion = !!channel && (!!chatFull?.linked_chat_id || (isBroadcastValue && canChangeInfo));
    const canEditDirectMessages = !!channel && isBroadcastValue && canChangeInfo;
    const canEditReactions = canChangeInfo;
    const canEditWelcomeMessages = !!currentChat && (channel ?
      (((isBroadcastValue && !channel.pFlags?.left) || !!channel.pFlags?.megagroup) &&
        !isMonoforum &&
        (isCreator || !!channel.admin_rights?.pFlags?.manage_welcome_messages || canChangeInfo)) :
      (isCreator || canChangeInfo));
    const canViewAdmins = !!currentChat && (channel ? (isAdmin || isCreator || (!isBroadcastValue && hasRights(currentChat, 'view_participants'))) : true);
    const canViewMembers = !!currentChat && hasRights(currentChat, 'view_participants');
    const canViewRecentActions = !!channel && (isAdmin || isCreator || hasRights(currentChat, 'just_admin'));
    const canViewKicked = !!channel && (isBroadcastValue || !!channel.pFlags?.megagroup) && (isAdmin || isCreator);
    const canViewAffiliates = !!channel &&
      isBroadcastValue &&
      !isMonoforum &&
      (hasRights(currentChat, 'post_messages') || canChangeInfo);
    const canViewStats = !!channel && !isMonoforum && !!chatFull?.pFlags?.can_view_stats;
    const canViewBoosts = !!channel &&
      !isMonoforum &&
      (isBroadcastValue || !!channel.pFlags?.megagroup) &&
      (isAdmin || isCreator || canViewStats);
    const boostsLevel = Number(channel?.level || 0) || 0;
    const linkedCommunityId = getLinkedCommunityId(currentChat);
    const canManageCommunity = !!channel &&
      (isBroadcastValue || !!channel.pFlags?.megagroup) &&
      !isMonoforum &&
      isCreator;
    const canEditStickers = !!channel && !!chatFull?.pFlags?.can_set_stickers;
    const hasServerPhoto = !photoRemoved && !!(currentChat?.photo && currentChat.photo._ !== 'chatPhotoEmpty');
    const hasPhoto = pendingPhoto ? !pendingPhoto.deleted : hasServerPhoto;
    const fallbackColorIndex = currentChat ? getPeerColorIndexById(currentChat.id) : 0;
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
      linkedChatId: chatFull?.linked_chat_id,
      linkedChatTitle,
      linkedCommunityId,
      linkedCommunityTitle,
      directMessagesState: computeDirectMessagesState(currentChat, chatFull, linkedMonoforumChat),
      reactionsLabel: computeReactionsLabel(chatFull),
      welcomeMessagePreview: computeWelcomeMessagePreview(chatFull, guardBotTitle),
      permissionsSummary: computePermissionsSummary(currentChat, isBroadcastValue),
      inviteLinksCount,
      adminsCount: chatFull?.admins_count,
      membersCount: chatFull?.participants_count ?? currentChat?.participants_count,
      kickedCount: chatFull?.kicked_count,
      requestsCount: chatFull?.requests_pending,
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
      hasEmojiStatus: !!(emojiStatus && emojiStatus._ !== 'emojiStatusEmpty'),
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
    const channel = chat?._ === 'channel' ? chat : undefined;
    topics = !!channel?.pFlags?.forum;
    autotranslation = !!channel?.pFlags?.autotranslation;
    signatures = !!channel?.pFlags?.signatures;
    signatureProfiles = signatures && !!channel?.pFlags?.signature_profiles;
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
        const [loadedChat, loadedFull, broadcast] = await Promise.all([
          options.managers.appChatsManager.getChat(options.payload.chatId),
          options.managers.appProfileManager.getChatFull(options.payload.chatId, true),
          options.managers.appChatsManager.isBroadcast(options.payload.chatId)
        ]);
        if(disposed) {
          return false;
        }
        chat = loadedChat;
        chatFull = loadedFull;
        isBroadcastValue = broadcast;
        title = chat.title;
        about = chatFull.about || '';
        channelColor = extractPeerColor(chat?.color);
        profileColor = extractPeerColor(chat?.profile_color);
        emojiStatus = chat.emoji_status;
        pendingPhoto = undefined;
        photoRemoved = false;
        linkedChatTitle = undefined;
        linkedMonoforumChat = undefined;
        linkedCommunityTitle = undefined;
        guardBotTitle = undefined;
        inviteLinksCount = undefined;

        const location = getChannelLocation(chatFull);
        locationAddress = location ? location.address : '';
        locationLatitude = location ? String(location.latitude) : '';
        locationLongitude = location ? String(location.longitude) : '';
        updateFlags();

        const extraRequests = [];
        if(chatFull?.linked_chat_id && typeof options.managers.appChatsManager?.getChat === 'function') {
          extraRequests.push(
            Promise.resolve(options.managers.appChatsManager.getChat(chatFull.linked_chat_id)).then((linkedChat) => {
              if(!disposed && linkedChat?.title) {
                linkedChatTitle = linkedChat.title;
              }
            })
          );
        }
        const monoforumId = chat?.linked_monoforum_id || chatFull?.linked_monoforum_id;
        if(monoforumId && typeof options.managers.appChatsManager?.getChat === 'function') {
          extraRequests.push(
            Promise.resolve(options.managers.appChatsManager.getChat(monoforumId)).then((monoChat) => {
              if(!disposed && monoChat) {
                linkedMonoforumChat = monoChat;
              }
            })
          );
        }
        const linkedCommunityId = getLinkedCommunityId(chat);
        if(linkedCommunityId && typeof options.managers.appChatsManager?.getChat === 'function') {
          extraRequests.push(
            Promise.resolve(options.managers.appChatsManager.getChat(linkedCommunityId)).then((community) => {
              if(!disposed && community?.title) {
                linkedCommunityTitle = community.title;
              }
            })
          );
        }
        if(chatFull?.guard_bot_id && typeof options.managers.appUsersManager?.getUser === 'function') {
          extraRequests.push(
            Promise.resolve(options.managers.appUsersManager.getUser(chatFull.guard_bot_id)).then((guardBot) => {
              if(!disposed && guardBot) {
                guardBotTitle = guardBot.username ? `@${guardBot.username}` : (guardBot.first_name || undefined);
              }
            })
          );
        }
        const canInviteLinks = !!chat && hasRights(chat, 'invite_links');
        if(canInviteLinks && typeof options.managers.appChatInvitesManager?.getExportedChatInvites === 'function') {
          extraRequests.push(
            Promise.resolve(options.managers.appChatInvitesManager.getExportedChatInvites({
              chatId: options.payload.chatId,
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
      if(disposed || !options.managers.appChatsManager?.editPhoto) {
        return false;
      }
      try {
        const resolved = await resolveUploadPayload(inputFile);
        await options.managers.appChatsManager.editPhoto(options.payload.chatId, resolved);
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
      if(disposed || !options.managers.appChatsManager?.editPhoto) {
        return false;
      }
      try {
        await options.managers.appChatsManager.editPhoto(options.payload.chatId);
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
        () => Promise.resolve(options.managers.appChatsManager.updateColor(options.payload.chatId, params)),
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
      emojiStatus = value && value._ === 'emojiStatusEmpty' ? undefined : value;
      emit();
      return runToggle(
        () => Promise.resolve(options.managers.appChatsManager.updateEmojiStatus(options.payload.chatId, value)),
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
          saves.push(Promise.resolve(options.managers.appChatsManager.editTitle(options.payload.chatId, title)));
        }
        if(about !== (snapshot.chatFull.about || '')) {
          saves.push(Promise.resolve(options.managers.appChatsManager.editAbout(options.payload.chatId, about)));
        }
        const locationDraft = getLocationDraft(locationAddress, locationLatitude, locationLongitude);
        if(snapshot.locationChanged && snapshot.canChangeLocation) {
          saves.push(Promise.resolve(options.managers.appChatsManager.editLocation(options.payload.chatId, locationDraft.value)));
        }
        if(pendingPhoto && options.managers.appChatsManager?.editPhoto) {
          if(pendingPhoto.deleted) {
            saves.push(Promise.resolve(options.managers.appChatsManager.editPhoto(options.payload.chatId)));
          } else {
            const resolved = await resolveUploadPayload(pendingPhoto.upload);
            saves.push(Promise.resolve(options.managers.appChatsManager.editPhoto(options.payload.chatId, resolved)));
          }
        }
        await Promise.all(saves);
        if(snapshot.locationChanged && snapshot.canChangeLocation) {
          if(locationDraft.value) {
            chatFull.location = toChannelLocation(locationDraft.value);
          } else {
            delete chatFull.location;
          }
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
        () => Promise.resolve(options.managers.appChatsManager.toggleForum(options.payload.chatId, enabled)),
        () => topics = previous
      );
    },
    async toggleAutotranslation(enabled) {
      const previous = autotranslation;
      autotranslation = enabled;
      emit();
      return runToggle(
        () => Promise.resolve(options.managers.appChatsManager.toggleAutotranslation(options.payload.chatId, enabled)),
        () => autotranslation = previous
      );
    },
    async toggleSignatures(enabled, profiles) {
      const previous = [signatures, signatureProfiles];
      signatures = enabled;
      signatureProfiles = profiles;
      emit();
      return runToggle(
        () => Promise.resolve(options.managers.appChatsManager.toggleSignatures(options.payload.chatId, enabled, profiles)),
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
        () => Promise.resolve(options.managers.appChatsManager.togglePreHistoryHidden(options.payload.chatId, !enabled)),
        () => chatHistory = previous
      );
    },
    dispose() {
      disposed = true;
      listeners.clear();
    }
  };
}
