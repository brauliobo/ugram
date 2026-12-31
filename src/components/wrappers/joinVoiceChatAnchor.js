import wrapUrl from '@lib/richTextProcessor/wrapUrl';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import backend from '@backend';
import {GroupCallRefKind} from '@backend/model';
import {hostEvents, HOST_EVENTS} from '@/host';
export default function wrapJoinVoiceChatAnchor(message) {
    const action = message.action;
    // 1-on-1 chats with a User peer mean this is a TdE2E conference invite —
    // legacy voice chats only live in chats/channels. Route the invite straight
    // into `appImManager.joinConference` — the single conference-join policy entry
    // point, which owns the support gate, the leave-current-call confirmation and
    // the dead-link error UX — via `inputGroupCallInviteMessage`, the canonical
    // form for joining from a service message (see tdesktop
    // window_session_controller.cpp:993 and calls_group_call.cpp:4254).
    if (message.peerId.isUser()) {
        const inviteInput = backend.model.input.groupCallRef({
            kind: GroupCallRefKind.INVITE_MESSAGE,
            msgId: getServerMessageId(message.mid)
        });
        const a = document.createElement('a');
        a.classList.add('anchor-join-conference');
        // Keep this render-path module independent from appImManager's import graph.
        // The manager owns the intent through rootScope and handles all join errors.
        attachClickEvent(a, () => {
            hostEvents.emitLocal(HOST_EVENTS.JOIN_CONFERENCE, inviteInput);
        });
        return a;
    }
    // Legacy voice/video chat in a group/channel — keep the existing tg://
    // URL flow which routes through appImManager.joinGroupCall. Only the
    // messageActionGroupCall / messageActionInviteToGroupCall variants carry
    // an InputGroupCall on their `call` field; messageActionConferenceCall
    // does not (and never appears for a chat peer in current servers).
    const call = action.call;
    if (!backend.model.call.isInputGroupCall(call)) {
        return document.createElement('span');
    }
    const { onclick, url } = wrapUrl(`tg://voicechat?chat_id=${message.peerId.toChatId()}&id=${call.id}&access_hash=${backend.model.call.inputGroupCallAccessHash(call)}`);
    if (!onclick) {
        return document.createElement('span');
    }
    const a = document.createElement('a');
    a.href = url;
    a.setAttribute('onclick', onclick + '(this)');
    return a;
}
