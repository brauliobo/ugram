import '@helpers/peerIdPolyfill';
import {describe, expect, it} from 'vitest';
import type {Message} from '@layer';
import {
  canRedialCall,
  getCallStatus,
  getCallStatusClass
} from '@components/sidebarLeft/tabs/callsModel';
import {createCallHistoryRequest} from '@lib/calls/callHistory';

function callMessage(overrides: Partial<Extract<Message, {_: 'messageService'}>> = {}): Message {
  return {
    _: 'messageService',
    id: 10,
    date: 1700000000,
    peer_id: {_: 'peerUser', user_id: 42},
    pFlags: {},
    action: {
      _: 'messageActionPhoneCall',
      pFlags: {},
      call_id: 1
    },
    ...overrides
  } as Message;
}

describe('Calls tab model', () => {
  it('builds the tdesktop-compatible call history request', () => {
    expect(createCallHistoryRequest(91, 20)).toEqual({
      peer: {_: 'inputPeerEmpty'},
      q: '',
      filter: {_: 'inputMessagesFilterPhoneCalls', pFlags: {}},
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
    expect(getCallStatus(callMessage({pFlags: {out: true}}))).toBe('Outgoing');
    expect(getCallStatus(callMessage())).toBe('Incoming');
    expect(getCallStatus(callMessage({
      action: {
        _: 'messageActionPhoneCall',
        pFlags: {},
        call_id: 1,
        reason: {_: 'phoneCallDiscardReasonMissed'}
      }
    }))).toBe('Missed');
    expect(getCallStatusClass(callMessage({
      action: {
        _: 'messageActionPhoneCall',
        pFlags: {},
        call_id: 1,
        reason: {_: 'phoneCallDiscardReasonMissed'}
      }
    }))).toBe('missed');
  });

  it('allows redial only for user peers', () => {
    expect(canRedialCall(callMessage())).toBe(true);
    expect(canRedialCall(callMessage({peer_id: {_: 'peerChat', chat_id: 42}}))).toBe(false);
  });
});
