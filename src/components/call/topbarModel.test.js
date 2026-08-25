import {describe, expect, it} from 'vitest';
import CALL_STATE from '@lib/calls/callState';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import RTMP_STATE from '@lib/calls/rtmpState';
import {callPlateState, privateCallStatus} from './topbarModel';

describe('call topbar model', () => {
  it('maps private call progress and mute state', () => {
    expect(callPlateState('private', {connectionState: CALL_STATE.CONNECTED, isMuted: true})).toEqual({closed: false, name: 'muted'});
    expect(privateCallStatus({connectionState: CALL_STATE.PENDING, isOutgoing: true})).toEqual({duration: '', key: 'Call.StatusRinging'});
  });

  it('maps group and stream transitions without UI framework state', () => {
    expect(callPlateState('group', {state: GROUP_CALL_STATE.MUTED_BY_ADMIN}).name).toBe('muted-by-admin');
    expect(callPlateState('rtmp', {state: RTMP_STATE.CONNECTING}).name).toBe('connecting');
    expect(callPlateState('rtmp', {state: RTMP_STATE.CLOSED}).closed).toBe(true);
  });
});
