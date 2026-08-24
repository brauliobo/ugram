import { createSignal } from 'solid-js';
import rtmpCallsController from '@lib/calls/rtmpCallsController';
import { subscribeOn } from '@helpers/solid/subscribeOn';
import { NULL_PEER_ID } from '@appManagers/constants';
export function useCurrentRtmpCall() {
    const [call, setCall] = createSignal(rtmpCallsController.currentCall, { equals: false });
    const [peerId, setPeerId] = createSignal(NULL_PEER_ID);
    subscribeOn(rtmpCallsController)('currentCallChanged', (call) => {
        setCall(call);
        setPeerId(call === null || call === void 0 ? void 0 : call.peerId);
    });
    subscribeOn(rtmpCallsController)('startedJoining', (peerId) => {
        setPeerId(peerId);
    });
    return { call, peerId };
}
