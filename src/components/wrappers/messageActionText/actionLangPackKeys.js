import {MessageActionKind} from '@backend/model';

/**
 * Provider-neutral mapping from `MessageActionKind` (plus `.type` / `You`
 * suffixes used by call and self-triggered group actions) to i18n keys.
 * Mirrors the `messageAction*` entries in `src/lib/langPack.js`.
 */
export const ACTION_LANG_PACK_KEYS = Object.freeze({
  [MessageActionKind.CHAT_CREATE]: 'ActionCreateGroup',
  [`${MessageActionKind.CHAT_CREATE}You`]: 'ActionYouCreateGroup',
  [MessageActionKind.CHAT_EDIT_TITLE]: 'ActionChangedTitle',
  [MessageActionKind.CHAT_EDIT_PHOTO]: 'ActionChangedPhoto',
  [MessageActionKind.CHAT_EDIT_VIDEO]: 'ActionChangedVideo',
  [MessageActionKind.CHAT_DELETE_PHOTO]: 'ActionRemovedPhoto',
  [MessageActionKind.CHAT_RETURN]: 'ActionAddUserSelf',
  [`${MessageActionKind.CHAT_RETURN}You`]: 'ActionAddUserSelfYou',
  [MessageActionKind.CHAT_JOINED]: 'ActionAddUserSelfMega',
  [`${MessageActionKind.CHAT_JOINED}You`]: 'ChannelMegaJoined',
  [MessageActionKind.CHAT_ADD_USER]: 'ActionAddUser',
  [MessageActionKind.CHAT_ADD_USERS]: 'ActionAddUser',
  [MessageActionKind.CHAT_LEAVE]: 'ActionLeftUser',
  [`${MessageActionKind.CHAT_LEAVE}You`]: 'YouLeft',
  [MessageActionKind.CHAT_DELETE_USER]: 'ActionKickUser',
  [MessageActionKind.CHAT_JOINED_BY_LINK]: 'ActionInviteUser',
  [MessageActionKind.PIN_MESSAGE]: 'Chat.Service.Group.UpdatedPinnedMessage',
  [MessageActionKind.CONTACT_SIGN_UP]: 'Chat.Service.PeerJoinedTelegram',
  [MessageActionKind.CHANNEL_CREATE]: 'ActionCreateChannel',
  [MessageActionKind.CHANNEL_EDIT_TITLE]: 'Chat.Service.Channel.UpdatedTitle',
  [MessageActionKind.CHANNEL_EDIT_PHOTO]: 'Chat.Service.Channel.UpdatedPhoto',
  [MessageActionKind.CHANNEL_EDIT_VIDEO]: 'Chat.Service.Channel.UpdatedVideo',
  [MessageActionKind.CHANNEL_DELETE_PHOTO]: 'Chat.Service.Channel.RemovedPhoto',
  [MessageActionKind.HISTORY_CLEAR]: 'HistoryCleared',
  [MessageActionKind.DISCUSSION_STARTED]: 'DiscussionStarted',
  [MessageActionKind.CHANNEL_JOINED]: 'ChannelJoined',
  [MessageActionKind.CHANNEL_MIGRATE_FROM]: 'ActionMigrateFromGroup',
  [`${MessageActionKind.PHONE_CALL}.video_in_ok`]: 'ChatList.Service.VideoCall.incoming',
  [`${MessageActionKind.PHONE_CALL}.video_out_ok`]: 'ChatList.Service.VideoCall.outgoing',
  [`${MessageActionKind.PHONE_CALL}.video_missed`]: 'ChatList.Service.VideoCall.Missed',
  [`${MessageActionKind.PHONE_CALL}.video_cancelled`]: 'ChatList.Service.VideoCall.Cancelled',
  [`${MessageActionKind.PHONE_CALL}.in_ok`]: 'ChatList.Service.Call.incoming',
  [`${MessageActionKind.PHONE_CALL}.out_ok`]: 'ChatList.Service.Call.outgoing',
  [`${MessageActionKind.PHONE_CALL}.missed`]: 'ChatList.Service.Call.Missed',
  [`${MessageActionKind.PHONE_CALL}.cancelled`]: 'ChatList.Service.Call.Cancelled',
  [`${MessageActionKind.GROUP_CALL}.started`]: 'Chat.Service.VoiceChatStarted.Channel',
  [`${MessageActionKind.GROUP_CALL}.started_by`]: 'Chat.Service.VoiceChatStarted',
  [`${MessageActionKind.GROUP_CALL}.started_byYou`]: 'Chat.Service.VoiceChatStartedYou',
  [`${MessageActionKind.GROUP_CALL}.ended`]: 'Chat.Service.VoiceChatFinished.Channel',
  [`${MessageActionKind.GROUP_CALL}.ended_by`]: 'Chat.Service.VoiceChatFinished',
  [`${MessageActionKind.GROUP_CALL}.ended_byYou`]: 'Chat.Service.VoiceChatFinishedYou',
  [MessageActionKind.BOT_ALLOWED]: 'Chat.Service.BotPermissionAllowed'
});
