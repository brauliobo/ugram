import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const read = (file) => readFileSync(resolve(process.cwd(), file), 'utf8');

describe('group call UI remainder contracts', () => {
  it('keeps join-as selection in a dedicated Vapor popup and forwards the saved identity', () => {
    const popup = read('src/components/groupCall/GroupCallJoinAsPopup.vue');
    const popupController = read('src/components/groupCall/joinAsPopup.js');
    const joinEntryPoint = read('src/lib/appImManager.js');

    expect(popup).toContain('<script setup vapor>');
    expect(popup).toContain('role="radiogroup"');
    expect(popup).toContain('VoiceChat.JoinAs.Remember');
    expect(popupController).toContain('VueRegionMode.PURE_VAPOR');
    expect(joinEntryPoint).toContain('getGroupCallJoinAs(chatId)');
    expect(joinEntryPoint).toContain('showGroupCallJoinAsPopup');
    expect(joinEntryPoint).toContain('saveDefaultGroupCallJoinAs');
    expect(joinEntryPoint).toContain('(!defaultJoinAs || !hadExistingCall)');
    expect(joinEntryPoint).toContain('joinGroupCall(chatId, call.id, true, false, undefined, joinAsPeerId)');
  });

  it('renders call-chat entities and keeps paid Stars behind the manager wrapper', () => {
    const chat = read('src/vue/call/GroupCallChat.vue');

    expect(chat).toContain('parseMarkdown');
    expect(chat).toContain('mergeEntities');
    expect(chat).toContain('wrapRichText');
    expect(chat).toContain('getGroupCallStars');
    expect(chat).toContain('allowPaidStars');
    expect(chat).toContain('!isEncrypted');
    expect(chat).not.toContain('invokeApi(');
  });

  it('gates participant moderation and encrypted-message deletion by server capabilities', () => {
    const popup = read('src/vue/call/GroupCallPopup.vue');
    const chat = read('src/vue/call/GroupCallChat.vue');

    expect(popup).toContain("hasRights(props.instance.chatId, 'manage_call')");
    expect(popup).toContain("hasRights(props.instance.chatId, 'ban_users')");
    expect(popup).toContain('appChatsManager.kickFromChat');
    expect(popup).toContain('appUsersManager.toggleBlock');
    expect(popup).toContain('descriptionLangArgs: [peerTitle]');
    expect(popup).toContain('VoiceChat.RemovePeer.Confirm.Channel');
    expect(popup).toContain('props.instance.e2e || !props.instance.chatId');
    expect(chat).toContain('deleteGroupCallParticipantMessages');
    expect(chat).toContain('v-if="!isEncrypted"');
  });

  it('exposes scheduled state and invitation feedback in call settings', () => {
    const settings = read('src/vue/call/CallSettingsPopup.vue');

    expect(settings).toContain('call-settings-scheduled-panel');
    expect(settings).toContain('call-settings-scheduled-section');
    expect(settings).toContain('CallSettings.ScheduledSubscribed');
    expect(settings).toContain('VoiceChat.Invite.InvitedCount');
    expect(settings).toContain('inviteMembers');
  });
});
