export const ProfileDialogSection = Object.freeze({
  posts: 'stories',
  sharedMedia: 'media',
  commonGroups: 'groups'
});

export function getUserProfileDialogCapabilities({peerId, myId, user, fullUser, isContact}) {
  const isSelf = peerId === myId;
  const isBot = !!user?.pFlags?.bot;
  const isSupport = !!user?.pFlags?.support;
  const blocked = !!fullUser?.pFlags?.blocked;

  return {
    addContact: !isSelf && !isBot && !isContact,
    block: !isSelf && !isSupport && !blocked,
    call: !isSelf && !isBot && !!fullUser?.pFlags?.phone_calls_available && !fullUser?.pFlags?.phone_calls_private,
    editContact: !isSelf && !!isContact,
    message: !isSelf,
    report: !isSelf && !isSupport,
    shareContact: !isSelf && !!isContact && !!user?.phone,
    unblock: !isSelf && !isSupport && blocked
  };
}

export function getUserProfileDialogEntries({fullUser, mediaCount}) {
  const storiesCount = fullUser?.stories?.stories?.length || 0;
  const hasPosts = storiesCount > 0 || !!fullUser?.pFlags?.stories_pinned_available;
  const commonGroupsCount = fullUser?.common_chats_count || 0;

  return [{
    count: storiesCount,
    section: ProfileDialogSection.posts,
    visible: hasPosts
  }, {
    count: mediaCount,
    section: ProfileDialogSection.sharedMedia,
    visible: mediaCount !== undefined
  }, {
    count: commonGroupsCount,
    section: ProfileDialogSection.commonGroups,
    visible: commonGroupsCount > 0
  }];
}

export function getUserProfileDataCenter(user, fullUser) {
  return fullUser?.profile_photo?.dc_id || user?.photo?.dc_id;
}
