import {describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  window.matchMedia = () => ({matches: false});
});

import backend from '@backend';
import {
  AdminLogActionKind,
  AttachMenuPeerKind,
  BaseThemeKind,
  EntityKind,
  InlineQueryPeerKind,
  MessageActionKind
} from '@backend/model';
import {ACTION_LANG_PACK_KEYS} from '@components/wrappers/messageActionText/actionLangPackKeys';
import {resolveAdminLog} from '@components/chat/bubbleParts/adminLogsResolver/index';
import {MARKDOWN_ENTITY_KINDS, SINGLE_ENTITY_KINDS} from '@lib/richTextProcessor';

describe('N2 discriminator map conversions: da7f214d9 parity', () => {
  it('ACTION_LANG_PACK_KEYS covers all expected messageAction* kinds', () => {
    const msgModel = backend.model.message;
    const expectedEntries = [
      ['messageActionChatCreate', '', 'ActionCreateGroup'],
      ['messageActionChatCreate', 'You', 'ActionYouCreateGroup'],
      ['messageActionChatEditTitle', '', 'ActionChangedTitle'],
      ['messageActionChatEditPhoto', '', 'ActionChangedPhoto'],
      ['messageActionChatEditVideo', '', 'ActionChangedVideo'],
      ['messageActionChatDeletePhoto', '', 'ActionRemovedPhoto'],
      ['messageActionChatReturn', '', 'ActionAddUserSelf'],
      ['messageActionChatReturn', 'You', 'ActionAddUserSelfYou'],
      ['messageActionChatJoined', '', 'ActionAddUserSelfMega'],
      ['messageActionChatJoined', 'You', 'ChannelMegaJoined'],
      ['messageActionChatAddUser', '', 'ActionAddUser'],
      ['messageActionChatAddUsers', '', 'ActionAddUser'],
      ['messageActionChatLeave', '', 'ActionLeftUser'],
      ['messageActionChatLeave', 'You', 'YouLeft'],
      ['messageActionChatDeleteUser', '', 'ActionKickUser'],
      ['messageActionChatJoinedByLink', '', 'ActionInviteUser'],
      ['messageActionPinMessage', '', 'Chat.Service.Group.UpdatedPinnedMessage'],
      ['messageActionContactSignUp', '', 'Chat.Service.PeerJoinedTelegram'],
      ['messageActionChannelCreate', '', 'ActionCreateChannel'],
      ['messageActionChannelEditTitle', '', 'Chat.Service.Channel.UpdatedTitle'],
      ['messageActionChannelEditPhoto', '', 'Chat.Service.Channel.UpdatedPhoto'],
      ['messageActionChannelEditVideo', '', 'Chat.Service.Channel.UpdatedVideo'],
      ['messageActionChannelDeletePhoto', '', 'Chat.Service.Channel.RemovedPhoto'],
      ['messageActionHistoryClear', '', 'HistoryCleared'],
      ['messageActionDiscussionStarted', '', 'DiscussionStarted'],
      ['messageActionChannelJoined', '', 'ChannelJoined'],
      ['messageActionChannelMigrateFrom', '', 'ActionMigrateFromGroup'],
      ['messageActionPhoneCall', '.video_in_ok', 'ChatList.Service.VideoCall.incoming'],
      ['messageActionPhoneCall', '.video_out_ok', 'ChatList.Service.VideoCall.outgoing'],
      ['messageActionPhoneCall', '.video_missed', 'ChatList.Service.VideoCall.Missed'],
      ['messageActionPhoneCall', '.video_cancelled', 'ChatList.Service.VideoCall.Cancelled'],
      ['messageActionPhoneCall', '.in_ok', 'ChatList.Service.Call.incoming'],
      ['messageActionPhoneCall', '.out_ok', 'ChatList.Service.Call.outgoing'],
      ['messageActionPhoneCall', '.missed', 'ChatList.Service.Call.Missed'],
      ['messageActionPhoneCall', '.cancelled', 'ChatList.Service.Call.Cancelled'],
      ['messageActionGroupCall', '.started', 'Chat.Service.VoiceChatStarted.Channel'],
      ['messageActionGroupCall', '.started_by', 'Chat.Service.VoiceChatStarted'],
      ['messageActionGroupCall', '.started_byYou', 'Chat.Service.VoiceChatStartedYou'],
      ['messageActionGroupCall', '.ended', 'Chat.Service.VoiceChatFinished.Channel'],
      ['messageActionGroupCall', '.ended_by', 'Chat.Service.VoiceChatFinished'],
      ['messageActionGroupCall', '.ended_byYou', 'Chat.Service.VoiceChatFinishedYou'],
      ['messageActionBotAllowed', '', 'Chat.Service.BotPermissionAllowed']
    ];
    expect(Object.keys(ACTION_LANG_PACK_KEYS)).toHaveLength(42);

    for(const [baseTl, suffix, expectedI18n] of expectedEntries) {
      const kind = msgModel.actionKind({_: baseTl});
      expect(kind, `missing MessageActionKind for ${baseTl}`).not.toBe(MessageActionKind.UNKNOWN);
      expect(ACTION_LANG_PACK_KEYS[kind + suffix], `mismatch for ${baseTl}${suffix}`).toBe(expectedI18n);
    }
  });

  it('adminLogsResolver maps all 21 serviceActions, 9 toggleActions, 3 defaultMessageActions, and unknown', () => {
    const makeArgs = (action, isBroadcast = false) => ({
      event: {date: 1700000000, user_id: 10, action},
      peerId: 10,
      channelId: 20,
      isBroadcast,
      isOut: false,
      makePeerTitle: (id) => document.createTextNode(`peer:${id}`),
      makeMessagePeerTitle: (id) => document.createTextNode(`msgpeer:${id}`),
      middleware: () => true
    });

    const serviceCases = [
      [{_: 'channelAdminLogEventActionChangeTitle', new_value: 'New'}, 'AdminLog.ChangeTitleGroup', 'AdminLog.ChangeTitleChannel'],
      [{_: 'channelAdminLogEventActionChangePhoto'}, 'AdminLog.ChangePhotoGroup', 'AdminLog.ChangePhotoChannel'],
      [{_: 'channelAdminLogEventActionParticipantJoin'}, 'AdminLog.ParticipantJoinedGroup', 'AdminLog.ParticipantJoinedChannel'],
      [{_: 'channelAdminLogEventActionParticipantLeave'}, 'AdminLog.ParticipantLeftGroup', 'AdminLog.ParticipantLeftChannel'],
      [{_: 'channelAdminLogEventActionChangeStickerSet'}, 'AdminLog.ChangeStickerSet', 'AdminLog.ChangeStickerSet'],
      [{_: 'channelAdminLogEventActionChangeLinkedChat'}, 'AdminLog.ChangeLinkedChat', 'AdminLog.ChangeLinkedChat'],
      [{_: 'channelAdminLogEventActionChangeLocation'}, 'AdminLog.ChangeLocationGroup', 'AdminLog.ChangeLocationChannel'],
      [{_: 'channelAdminLogEventActionStartGroupCall'}, 'AdminLog.StartGroupCall', 'AdminLog.StartGroupCall'],
      [{_: 'channelAdminLogEventActionDiscardGroupCall'}, 'AdminLog.DiscardGroupCall', 'AdminLog.DiscardGroupCall'],
      [{_: 'channelAdminLogEventActionParticipantJoinByInvite'}, 'AdminLog.ParticipantJoinedByInvite', 'AdminLog.ParticipantJoinedByInvite'],
      [{_: 'channelAdminLogEventActionExportedInviteDelete'}, 'AdminLog.ExportedInviteDeleted', 'AdminLog.ExportedInviteDeleted'],
      [{_: 'channelAdminLogEventActionExportedInviteRevoke'}, 'AdminLog.ExportedInviteRevoked', 'AdminLog.ExportedInviteRevoked'],
      [{_: 'channelAdminLogEventActionExportedInviteEdit'}, 'AdminLog.ExportedInviteEdit', 'AdminLog.ExportedInviteEdit'],
      [{_: 'channelAdminLogEventActionChangeAvailableReactions'}, 'AdminLog.ChangeAvailableReactions', 'AdminLog.ChangeAvailableReactions'],
      [{_: 'channelAdminLogEventActionChangeUsernames'}, 'AdminLog.ChangeUsernames', 'AdminLog.ChangeUsernames'],
      [{_: 'channelAdminLogEventActionChangePeerColor'}, 'AdminLog.ChangePeerColor', 'AdminLog.ChangePeerColor'],
      [{_: 'channelAdminLogEventActionChangeProfilePeerColor'}, 'AdminLog.ChangeProfilePeerColor', 'AdminLog.ChangeProfilePeerColor'],
      [{_: 'channelAdminLogEventActionChangeWallpaper'}, 'AdminLog.ChangeWallpaper', 'AdminLog.ChangeWallpaper'],
      [{_: 'channelAdminLogEventActionChangeEmojiStatus'}, 'AdminLog.ChangeEmojiStatus', 'AdminLog.ChangeEmojiStatus'],
      [{_: 'channelAdminLogEventActionChangeEmojiStickerSet'}, 'AdminLog.ChangeEmojiStickerSet', 'AdminLog.ChangeEmojiStickerSet'],
      [{_: 'channelAdminLogEventActionParticipantSubExtend'}, 'AdminLog.ParticipantSubscriptionExtended', 'AdminLog.ParticipantSubscriptionExtended']
    ];
    expect(serviceCases).toHaveLength(21);
    for(const [action] of serviceCases) {
      expect(backend.model.participant.adminLogActionKind(action)).not.toBe(AdminLogActionKind.UNKNOWN);
      const groupEntry = resolveAdminLog(makeArgs(action, false));
      const chanEntry = resolveAdminLog(makeArgs(action, true));
      expect(groupEntry?.type, `group entry for ${action._}`).toBe('service');
      expect(chanEntry?.type, `channel entry for ${action._}`).toBe('service');
    }

    const toggleCases = [
      ['channelAdminLogEventActionToggleInvites', 'new_value'],
      ['channelAdminLogEventActionToggleSignatures', 'new_value'],
      ['channelAdminLogEventActionTogglePreHistoryHidden', 'new_value'],
      ['channelAdminLogEventActionToggleGroupCallSetting', 'join_muted'],
      ['channelAdminLogEventActionToggleNoForwards', 'new_value'],
      ['channelAdminLogEventActionToggleForum', 'new_value'],
      ['channelAdminLogEventActionToggleAntiSpam', 'new_value'],
      ['channelAdminLogEventActionToggleSignatureProfiles', 'new_value'],
      ['channelAdminLogEventActionToggleAutotranslation', 'new_value']
    ];
    expect(toggleCases).toHaveLength(9);
    for(const [_, prop] of toggleCases) {
      expect(resolveAdminLog(makeArgs({_, [prop]: true}))?.type).toBe('service');
      expect(resolveAdminLog(makeArgs({_, [prop]: false}))?.type).toBe('service');
    }

    const defaultMsgCases = [
      'channelAdminLogEventActionDeleteMessage',
      'channelAdminLogEventActionStopPoll',
      'channelAdminLogEventActionSendMessage'
    ];
    for(const _ of defaultMsgCases) {
      const msg = {_: 'message', id: 1, mid: 1, message: 'hi'};
      const entry = resolveAdminLog(makeArgs({_, message: msg}));
      expect(entry?.type).toBe('default');
      expect(entry?.message).toBe(msg);
      expect(resolveAdminLog(makeArgs({_, message: {_: 'messageEmpty'}}))).toBeNull();
    }

    // Unknown action preserves null return
    expect(resolveAdminLog(makeArgs({_: 'channelAdminLogEventActionUnknownFuture'}))).toBeNull();
  });

  it('AttachMenuPeerKind and InlineQueryPeerKind map every old TL key and preserve unknown', () => {
    const attachExpected = {
      attachMenuPeerTypeSameBotPM: AttachMenuPeerKind.SAME_BOT_PM,
      attachMenuPeerTypeBotPM: AttachMenuPeerKind.BOT_PM,
      attachMenuPeerTypePM: AttachMenuPeerKind.PM,
      attachMenuPeerTypeChat: AttachMenuPeerKind.CHAT,
      attachMenuPeerTypeBroadcast: AttachMenuPeerKind.BROADCAST
    };
    for(const [tl, kind] of Object.entries(attachExpected)) {
      expect(backend.model.peer.attachMenuPeerKind({_: tl})).toBe(kind);
    }
    expect(backend.model.peer.attachMenuPeerKind({_: 'attachMenuPeerTypeFuture'})).toBe(AttachMenuPeerKind.UNKNOWN);

    const inlineExpected = {
      inlineQueryPeerTypeSameBotPM: InlineQueryPeerKind.SAME_BOT_PM,
      inlineQueryPeerTypePM: InlineQueryPeerKind.PM,
      inlineQueryPeerTypeBotPM: InlineQueryPeerKind.BOT_PM,
      inlineQueryPeerTypeChat: InlineQueryPeerKind.CHAT,
      inlineQueryPeerTypeMegagroup: InlineQueryPeerKind.MEGAGROUP,
      inlineQueryPeerTypeBroadcast: InlineQueryPeerKind.BROADCAST
    };
    for(const [tl, kind] of Object.entries(inlineExpected)) {
      expect(backend.model.keyboard.inlineQueryPeerKind({_: tl})).toBe(kind);
    }
    expect(backend.model.keyboard.inlineQueryPeerKind({_: 'inlineQueryPeerTypeFuture'})).toBe(InlineQueryPeerKind.UNKNOWN);
  });

  it('EntityKind sets match expected markdown and single entity kinds, and BaseThemeKind covers all 4 themes', () => {
    const markdownExpected = {
      '`': 'messageEntityCode',
      '``': 'messageEntityPre',
      '**': 'messageEntityBold',
      '__': 'messageEntityItalic',
      '~~': 'messageEntityStrike',
      '_-_': 'messageEntityUnderline',
      '||': 'messageEntitySpoiler'
    };
    for(const [delim, tl] of Object.entries(markdownExpected)) {
      expect(backend.model.entity.kind({_: tl})).toBe(MARKDOWN_ENTITY_KINDS[delim]);
    }
    for(const tl of ['messageEntityPre', 'messageEntityCode', 'messageEntityFormattedDate']) {
      expect(SINGLE_ENTITY_KINDS.has(backend.model.entity.kind({_: tl}))).toBe(true);
    }
    expect(backend.model.entity.kind({_: 'messageEntityUnknownFuture'})).toBe(EntityKind.UNKNOWN);

    expect(backend.model.wallpaper.baseThemeKind({_: 'baseThemeClassic'})).toBe(BaseThemeKind.CLASSIC);
    expect(backend.model.wallpaper.baseThemeKind({_: 'baseThemeNight'})).toBe(BaseThemeKind.NIGHT);
    expect(backend.model.wallpaper.baseThemeKind({_: 'baseThemeDay'})).toBe(BaseThemeKind.DAY);
    expect(backend.model.wallpaper.baseThemeKind({_: 'baseThemeTinted'})).toBe(BaseThemeKind.TINTED);
  });
});
