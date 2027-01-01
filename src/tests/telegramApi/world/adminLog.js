const ADMIN_LOG_FLAG_BY_ACTION = {
  channelAdminLogEventActionParticipantJoin: 'join',
  channelAdminLogEventActionParticipantJoinByInvite: 'join',
  channelAdminLogEventActionParticipantJoinByRequest: 'join',
  channelAdminLogEventActionParticipantLeave: 'leave',
  channelAdminLogEventActionParticipantInvite: 'invite',
  channelAdminLogEventActionParticipantToggleAdmin: 'promote',
  channelAdminLogEventActionParticipantEditRank: 'edit_rank',
  channelAdminLogEventActionChangeTitle: 'info',
  channelAdminLogEventActionChangeAbout: 'info',
  channelAdminLogEventActionChangeUsername: 'info',
  channelAdminLogEventActionChangeUsernames: 'info',
  channelAdminLogEventActionChangePhoto: 'info',
  channelAdminLogEventActionChangeLocation: 'info',
  channelAdminLogEventActionChangeStickerSet: 'settings',
  channelAdminLogEventActionChangeEmojiStickerSet: 'settings',
  channelAdminLogEventActionChangeLinkedChat: 'settings',
  channelAdminLogEventActionChangeAvailableReactions: 'settings',
  channelAdminLogEventActionChangePeerColor: 'settings',
  channelAdminLogEventActionChangeProfilePeerColor: 'settings',
  channelAdminLogEventActionChangeWallpaper: 'settings',
  channelAdminLogEventActionChangeEmojiStatus: 'settings',
  channelAdminLogEventActionToggleInvites: 'settings',
  channelAdminLogEventActionToggleSignatures: 'settings',
  channelAdminLogEventActionTogglePreHistoryHidden: 'settings',
  channelAdminLogEventActionToggleNoForwards: 'settings',
  channelAdminLogEventActionToggleSlowMode: 'settings',
  channelAdminLogEventActionToggleAntiSpam: 'settings',
  channelAdminLogEventActionToggleAutotranslation: 'settings',
  channelAdminLogEventActionDefaultBannedRights: 'settings',
  channelAdminLogEventActionToggleForum: 'forums',
  channelAdminLogEventActionCreateTopic: 'forums',
  channelAdminLogEventActionEditTopic: 'forums',
  channelAdminLogEventActionDeleteTopic: 'forums',
  channelAdminLogEventActionPinTopic: 'forums',
  channelAdminLogEventActionUpdatePinned: 'pinned',
  channelAdminLogEventActionEditMessage: 'edit',
  channelAdminLogEventActionDeleteMessage: 'delete',
  channelAdminLogEventActionSendMessage: 'send',
  channelAdminLogEventActionStartGroupCall: 'group_call',
  channelAdminLogEventActionDiscardGroupCall: 'group_call',
  channelAdminLogEventActionParticipantMute: 'group_call',
  channelAdminLogEventActionParticipantUnmute: 'group_call',
  channelAdminLogEventActionToggleGroupCallSetting: 'group_call',
  channelAdminLogEventActionExportedInviteEdit: 'invites',
  channelAdminLogEventActionExportedInviteRevoke: 'invites',
  channelAdminLogEventActionExportedInviteDelete: 'invites',
  channelAdminLogEventActionParticipantSubExtend: 'sub_extend'
};

function adminLogFilterFlag(action) {
  if(action._ === 'channelAdminLogEventActionParticipantToggleBan') {
    if(action.new_participant?.banned_rights?.pFlags?.view_messages) return 'kick';
    if(action.prev_participant?.banned_rights?.pFlags?.view_messages) return 'unkick';
    return action.new_participant._ === 'channelParticipantBanned' ? 'ban' : 'unban';
  }
  return ADMIN_LOG_FLAG_BY_ACTION[action._];
}

export function recordAdminLog(world, chat, actorId, action) {
  chat.adminLogs ??= [];
  world.nextAdminLogId = (world.nextAdminLogId ?? 0n) + 1n;
  const entry = {
    _: 'channelAdminLogEvent',
    id: String(world.nextAdminLogId),
    date: ++world.now,
    user_id: actorId,
    action
  };
  chat.adminLogs.unshift(entry);
  return entry;
}

function adminLogSearchText(world, event) {
  const parts = [];
  const actor = world.users.get(event.user_id);
  if(actor) parts.push(actor.firstName, actor.lastName, actor.username);
  const visit = (value) => {
    if(!value || typeof(value) !== 'object' || ArrayBuffer.isView(value)) return;
    for(const [key, item] of Object.entries(value)) {
      if(key === '_' || key === 'id' || key === 'date' || key === 'access_hash') continue;
      if(typeof(item) === 'string') parts.push(item);
      else visit(item);
    }
  };
  visit(event.action);
  return parts.filter(Boolean).join(' ').toLowerCase();
}

export function queryAdminLogs(world, chat, {q, eventsFilter, adminIds, maxId, minId, limit}) {
  const needle = q.trim().toLowerCase();
  const events = (chat.adminLogs || []).filter((entry) => {
    const id = BigInt(entry.id);
    if(BigInt(maxId) && id >= BigInt(maxId)) return false;
    if(minId && id <= BigInt(minId)) return false;
    if(adminIds !== undefined && !adminIds.includes(entry.user_id)) return false;
    if(eventsFilter?.pFlags) {
      const flag = adminLogFilterFlag(entry.action);
      if(!eventsFilter.pFlags[flag]) return false;
    }
    if(needle && !adminLogSearchText(world, entry).includes(needle)) return false;
    return true;
  });
  return events.slice(0, limit);
}

export function deleteChannelMessages(world, chat, actorId, ids) {
  const messages = chat.messages.filter((message) => ids.includes(message.id));
  for(const message of messages) {
    recordAdminLog(world, chat, actorId, {
      _: 'channelAdminLogEventActionDeleteMessage',
      message: world.messageView(actorId, message)
    });
  }
  return world.deleteFromChannel(chat.id, ids);
}
