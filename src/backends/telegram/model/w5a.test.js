import {describe, expect, it} from 'vitest';
import telegramModel from './index.js';
import {ChatReactionsKind, ChatRight, NotificationSoundKind, NotifyScopeKind, ParticipantsFilterKind, PrivacyKeyKind} from '@backend/model';

describe('telegram model (W5a additions)', () => {
  it('reads and updates globalPrivacySettings immutably with exact pFlags', () => {
    const base = {
      _: 'globalPrivacySettings',
      pFlags: {
        keep_archived_unmuted: true,
        hide_read_marks: true
      },
      disallowed_gifts: {
        _: 'disallowedGiftsSettings',
        pFlags: {
          disallow_unique_stargifts: true
        }
      }
    };

    expect(telegramModel.privacy.isGiftDisallowed(base, 'disallow_unique_stargifts')).toBe(true);
    expect(telegramModel.privacy.isGiftDisallowed(base, 'disallow_limited_stargifts')).toBe(false);
    expect(telegramModel.privacy.privacyKeyKind({_: 'privacyKeyPhoneNumber'})).toBe(PrivacyKeyKind.PHONE_NUMBER);

    const next = telegramModel.privacy.applyGlobalSettings(base, {
      keepArchivedUnmuted: false,
      keepArchivedFolders: true,
      archiveAndMuteNonContacts: true,
      hideReadMarks: false,
      displayGiftsButton: true,
      newNonContactsRequirePremium: true,
      noncontactPeersPaidStars: 120,
      disallowedGifts: {
        disallow_limited_stargifts: true,
        disallow_unique_stargifts: false
      }
    });

    expect(next).toStrictEqual({
      _: 'globalPrivacySettings',
      pFlags: {
        keep_archived_folders: true,
        archive_and_mute_new_noncontact_peers: true,
        display_gifts_button: true,
        new_noncontact_peers_require_premium: true
      },
      noncontact_peers_paid_stars: 120,
      disallowed_gifts: {
        _: 'disallowedGiftsSettings',
        pFlags: {
          disallow_limited_stargifts: true
        }
      }
    });
    expect(base.pFlags.keep_archived_unmuted).toBe(true);

    const cleared = telegramModel.privacy.applyGlobalSettings(next, {
      disallowedGifts: {disallow_limited_stargifts: false}
    });
    expect('disallowed_gifts' in cleared).toBe(false);

    const autoDl = telegramModel.privacy.setAutoDownloadDisabled({pFlags: {}}, true);
    expect(autoDl.pFlags.disabled).toBe(true);
    const autoDlEnabled = telegramModel.privacy.setAutoDownloadDisabled(autoDl, false);
    expect('disabled' in autoDlEnabled.pFlags).toBe(false);
  });

  it('builds auth email verification shapes, compares password algo, and toggles call requests', () => {
    expect(telegramModel.auth.samePasswordAlgo(
      {current_algo: {_: 'passwordKdfAlgoSHA256SHA256PBKDF2HMACSHA512iter100000SHA256ModPow'}},
      {current_algo: {_: 'passwordKdfAlgoSHA256SHA256PBKDF2HMACSHA512iter100000SHA256ModPow'}}
    )).toBe(true);
    expect(telegramModel.auth.samePasswordAlgo(
      {current_algo: {_: 'passwordKdfAlgoUnknown'}},
      {current_algo: {_: 'passwordKdfAlgoSHA256SHA256PBKDF2HMACSHA512iter100000SHA256ModPow'}}
    )).toBe(false);
    expect(telegramModel.auth.createSentEmailCode({emailPattern: 'a@b.c', length: 6})).toStrictEqual({
      _: 'account.sentEmailCode',
      email_pattern: 'a@b.c',
      length: 6
    });
    expect(telegramModel.input.emailVerifyPurpose('login_change')).toStrictEqual({
      _: 'emailVerifyPurposeLoginChange'
    });
    expect(telegramModel.input.emailVerificationCode('123456')).toStrictEqual({
      _: 'emailVerificationCode',
      code: '123456'
    });
    const authUpdated = telegramModel.auth.withAuthorizationCallRequestsDisabled({pFlags: {current: true}}, true);
    expect(authUpdated.pFlags.call_requests_disabled).toBe(true);
  });

  it('builds admin rights, participants, folders, reactions, notifications, and wallpapers', () => {
    expect(telegramModel.peer.buildAdminRights({
      chat: {_: 'channel', pFlags: {}},
      flags: [ChatRight.CHANGE_INFO, ChatRight.DELETE_MESSAGES],
      visibleFlags: [ChatRight.CHANGE_INFO, ChatRight.DELETE_MESSAGES, ChatRight.BAN_USERS],
      originalRights: {_: 'chatAdminRights', pFlags: {manage_linked_peers: true, ban_users: true}}
    })).toStrictEqual({
      _: 'chatAdminRights',
      pFlags: {
        change_info: true,
        delete_messages: true,
        manage_linked_peers: true,
        other: true
      }
    });
    expect(telegramModel.input.chatAdminRights()).toStrictEqual({_: 'chatAdminRights', pFlags: {}});
    expect(telegramModel.input.participantsFilter(ParticipantsFilterKind.CONTACTS, 'hi')).toStrictEqual({
      _: 'channelParticipantsContacts',
      q: 'hi'
    });
    expect(telegramModel.participant.promotedByUserId({_: 'channelParticipantAdmin', promoted_by: 9})).toBe(9);
    expect(telegramModel.participant.promotedByUserId({_: 'chatParticipantAdmin', inviter_id: 10})).toBe(10);

    const folder = telegramModel.dialog.createEmptyFolder();
    const toggled = telegramModel.dialog.toggleFolderFlag(folder, 'contacts');
    expect(telegramModel.dialog.hasFolderFlag(toggled, 'contacts')).toBe(true);
    const chatlist = telegramModel.dialog.toChatlistFilter(toggled);
    expect(chatlist._).toBe('dialogFilterChatlist');
    expect(chatlist.pFlags).toStrictEqual({has_my_invites: true});

    expect(telegramModel.reaction.createChatReactions({kind: ChatReactionsKind.ALL, allowCustom: true})).toStrictEqual({
      _: 'chatReactionsAll',
      pFlags: {allow_custom: true}
    });
    expect(telegramModel.notification.createSound({kind: NotificationSoundKind.RINGTONE, id: '7'})).toStrictEqual({
      _: 'notificationSoundRingtone',
      id: '7'
    });
    expect(telegramModel.notification.notifyScopeKind({_: 'notifyUsers'})).toBe(NotifyScopeKind.USERS);
    expect(telegramModel.notification.notifyScopeKind({_: 'notifyPeer'})).toBeUndefined();
    expect(telegramModel.wallpaper.createColorWallPaper('#112233').settings.background_color).toBe(0x112233);
    expect(telegramModel.message.serviceActionLabel({action: {_: 'messageActionPinMessage'}})).toBe('PinMessage');
  });
});
