import '@helpers/peerIdPolyfill';
import { describe, expect, it, vi } from 'vitest';
vi.mock('@helpers/date', () => ({
    formatDateAccordingToTodayNew: () => ({ textContent: 'Nov 14' })
}));
import { canRedialCall, getCallDateText, getCallDateTime, getCallDurationText, getCallIcon, getCallPresentation, getCallStatus, getCallStatusClass, getCallStatusIcon, startCallForPeer } from '@components/sidebarLeft/tabs/callsModel';
import {createCallsController} from '@components/sidebarLeft/tabs/callsController';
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
            pFlags: {out: true},
            action: {
                _: 'messageActionPhoneCall',
                pFlags: {},
                call_id: 1,
                reason: { _: 'phoneCallDiscardReasonBusy' }
            }
        }))).toBe('Outgoing');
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
        expect(getCallStatus(callMessage({
            action: {
                _: 'messageActionPhoneCall',
                pFlags: {},
                call_id: 1,
                reason: { _: 'phoneCallDiscardReasonBusy' }
            }
        }))).toBe('Missed');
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
        expect(getCallStatusIcon(message)).toBe('arrow_prev');
        expect(getCallDurationText(message)).toBe('1 min 53 sec');
        expect(getCallDateText(message)).not.toContain('[object');
        expect(getCallDateTime(message)).toBe('2023-11-14T22:13:20.000Z');
        expect(getCallPresentation(message)).toMatchObject({
            icon: 'videocamera',
            statusIcon: 'arrow_prev',
            status: 'Incoming',
            duration: '1 min 53 sec',
            dateTime: '2023-11-14T22:13:20.000Z'
        });
        expect(getCallPresentation(message).date).not.toBe('');
    });
    it('keeps a short non-terminal page pageable and retries a failed page', async () => {
        const firstPage = callMessage({id: 20});
        const secondPage = callMessage({id: 10});
        const getCallHistory = vi.fn()
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce({messages: [firstPage], isEnd: false, nextOffsetId: 20})
            .mockResolvedValueOnce({messages: [firstPage, secondPage], isEnd: true});
        const controller = createCallsController({
            getCallHistory,
            pickContact: vi.fn(),
            startCall: vi.fn()
        });
        const snapshots = [];
        controller.subscribe((state) => snapshots.push(state));
        await controller.loadMore();
        expect(snapshots.at(-1).error).toBeInstanceOf(Error);
        await controller.loadMore();
        expect(snapshots.at(-1)).toMatchObject({messages: [firstPage], isEnd: false, error: undefined});
        await controller.loadMore();
        expect(snapshots.at(-1).messages).toEqual([firstPage, secondPage]);
        expect(getCallHistory.mock.calls).toEqual([[0], [0], [20]]);
    });
    it('loads once and routes picker and redial through injected dependencies', async () => {
        const message = callMessage();
        const getCallHistory = vi.fn().mockResolvedValue({messages: [message], isEnd: true});
        const pickContact = vi.fn().mockResolvedValue(77..toPeerId());
        const startCall = vi.fn();
        const controller = createCallsController({getCallHistory, pickContact, startCall});
        const snapshots = [];
        const unsubscribe = controller.subscribe((state) => snapshots.push(state));
        await controller.loadMore();
        await controller.loadMore();
        expect(getCallHistory).toHaveBeenCalledOnce();
        expect(snapshots.at(-1)).toMatchObject({messages: [message], isLoading: false, isEnd: true});
        expect(controller.redial(message)).toBe(true);
        expect(await controller.createCall()).toBe(true);
        expect(startCall.mock.calls).toEqual([[42], [77]]);
        unsubscribe();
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
