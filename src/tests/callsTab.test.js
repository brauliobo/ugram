import '@helpers/peerIdPolyfill';
import {describe, expect, it, vi} from 'vitest';
import {canRedialCall, startCallForPeer} from '@components/sidebarLeft/tabs/callsModel';
function callMessage(overrides = {}) {
    const base = Object.assign({ _: 'messageService', id: 10, date: 1700000000, peer_id: { _: 'peerUser', user_id: 42 }, pFlags: {}, action: {
            _: 'messageActionPhoneCall',
            pFlags: {},
            call_id: 1
        } }, overrides);
    base.peerId ??= base.peer_id.chat_id ? base.peer_id.chat_id.toPeerId(true) : base.peer_id.user_id.toPeerId(false);
    return base;
}
describe('Calls tab model', () => {
    it('allows redial only for user peers', () => {
        expect(canRedialCall(callMessage())).toBe(true);
        expect(canRedialCall(callMessage({ peer_id: { _: 'peerChat', chat_id: 42 } }))).toBe(false);
    });
    it('starts calls only for user recipients selected from Create New Call', () => {
        const start = vi.fn();
        const userPeer = { isUser: () => true, toUserId: () => 42 };
        const chatPeer = { isUser: () => false, toUserId: () => 0 };
        startCallForPeer(userPeer, start);
        startCallForPeer(chatPeer, start);
        expect(start).toHaveBeenCalledOnce();
        expect(start).toHaveBeenCalledWith(42);
    });
});
