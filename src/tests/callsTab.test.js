import '@helpers/peerIdPolyfill';
import { describe, expect, it, vi } from 'vitest';
vi.mock('@helpers/date', () => ({
    formatDateAccordingToTodayNew: () => ({ textContent: 'Nov 14' })
}));
import { canRedialCall, getCallDateText, getCallDurationText, getCallIcon, getCallPresentation, getCallStatus, getCallStatusClass, startCallForPeer } from '@components/sidebarLeft/tabs/callsModel';
import { createCallHistoryRequest } from '@lib/calls/callHistory';
function callMessage(overrides = {}) {
    return Object.assign({ _: 'messageService', id: 10, date: 1700000000, peer_id: { _: 'peerUser', user_id: 42 }, pFlags: {}, action: {
            _: 'messageActionPhoneCall',
            pFlags: {},
            call_id: 1
        } }, overrides);
}
describe('Calls tab model', () => {
    it('builds the tdesktop-compatible call history request', () => {
        expect(createCallHistoryRequest(91, 20)).toEqual({
            peer: { _: 'inputPeerEmpty' },
            q: '',
            filter: { _: 'inputMessagesFilterPhoneCalls', pFlags: {} },
            min_date: 0,
            max_date: 0,
            offset_id: 91,
            add_offset: 0,
            limit: 20,
            max_id: 0,
            min_id: 0,
            hash: 0
        });
    });
    it('classifies outgoing, incoming, and missed calls', () => {
        expect(getCallStatus(callMessage({ pFlags: { out: true } }))).toBe('Outgoing');
        expect(getCallStatus(callMessage())).toBe('Incoming');
        expect(getCallStatus(callMessage({
            action: {
                _: 'messageActionPhoneCall',
                pFlags: {},
                call_id: 1,
                reason: { _: 'phoneCallDiscardReasonMissed' }
            }
        }))).toBe('Missed');
        expect(getCallStatusClass(callMessage({
            action: {
                _: 'messageActionPhoneCall',
                pFlags: {},
                call_id: 1,
                reason: { _: 'phoneCallDiscardReasonMissed' }
            }
        }))).toBe('missed');
    });
    it('allows redial only for user peers', () => {
        expect(canRedialCall(callMessage())).toBe(true);
        expect(canRedialCall(callMessage({ peer_id: { _: 'peerChat', chat_id: 42 } }))).toBe(false);
    });
    it('projects call rows into render-safe icon, status, duration, and date values', () => {
        const message = callMessage({
            date: 1700000000,
            action: {
                _: 'messageActionPhoneCall',
                pFlags: { video: true },
                call_id: 1,
                duration: 113
            }
        });
        expect(getCallIcon(message)).toBe('videocamera');
        expect(getCallDurationText(message)).toBe('113s');
        expect(getCallDateText(message)).not.toContain('[object');
        expect(getCallPresentation(message)).toMatchObject({
            icon: 'videocamera',
            status: 'Incoming',
            duration: '113s'
        });
        expect(getCallPresentation(message).date).not.toBe('');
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
