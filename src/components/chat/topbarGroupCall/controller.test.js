import {describe, expect, it} from 'vitest';
import {normalizeCurrentGroupCall} from './controller';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';

describe('normalizeCurrentGroupCall', () => {
  it('removes a call once its closing transition reaches closed', () => {
    expect(normalizeCurrentGroupCall({state: GROUP_CALL_STATE.CLOSED})).toBeUndefined();
  });

  it('keeps active calls available to plate visibility decisions', () => {
    const instance = {state: GROUP_CALL_STATE.UNMUTED};
    expect(normalizeCurrentGroupCall(instance)).toBe(instance);
  });
});
