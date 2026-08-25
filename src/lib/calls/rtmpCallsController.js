import { MOUNT_CLASS_TO } from '@config/debug';
import EventListenerBase from '@helpers/eventListenerBase';
import { nextRandomUint } from '@helpers/random';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import { RTMP_UNIFIED_CHANNEL_ID, RTMP_UNIFIED_QUALITY } from '@lib/calls/constants';
import RTMP_STATE from '@lib/calls/rtmpState';
import { logger } from '@lib/logger';
const log = logger('RTMP');
export class RtmpCallInstance extends EventListenerBase {
    constructor(params) {
        super(false);
        Object.assign(this, params);
        this._state = RTMP_STATE.CONNECTING;
    }
    cleanup() {
        super.cleanup();
    }
    get state() {
        return this._state;
    }
    set state(value) {
        this._state = value;
        this.dispatchEvent('state', value);
    }
}
export class RtmpCallsController extends EventListenerBase {
    constructor() {
        super(...arguments);
        this.onGroupCallUpdate = (update) => {
            var _a;
            if (update.id !== ((_a = this.currentCall) === null || _a === void 0 ? void 0 : _a.call.id))
                return;
            if (update._ === 'groupCallDiscarded') {
                this.currentCall = undefined;
                return;
            }
            this.currentCall.call = update;
            this.dispatchEvent('currentCallChanged', this.currentCall);
        };
    }
    construct(managers) {
        this.managers = managers;
        rootScope.addEventListener('group_call_update', this.onGroupCallUpdate);
        apiManagerProxy.serviceMessagePort.addEventListener('rtmpStreamTime', ({ callId, time }) => {
            var _a;
            if (((_a = this.currentCall) === null || _a === void 0 ? void 0 : _a.call.id) === callId) {
                this.currentCall.lastKnownTime = time;
            }
        });
    }
    get currentCall() {
        return this._currentCall;
    }
    set currentCall(value) {
        var _a;
        if (this.currentCall === value) {
            return;
        }
        (_a = this._currentCall) === null || _a === void 0 ? void 0 : _a.cleanup();
        this.dispatchEvent('currentCallChanged', this._currentCall = value);
    }
    randomSsrc() {
        // random signed int32
        return (Math.random() < 0.5 ? -1 : 1) * nextRandomUint(16);
    }
    getJoinPayload(ssrc) {
        const innerData = {
            'fingerprints': [],
            'pwd': '',
            'ssrc': ssrc,
            'ssrc-groups': [],
            'ufrag': ''
        };
        return {
            _: 'dataJSON',
            data: JSON.stringify(innerData)
        };
    }
    async joinCall(chatId) {
        var _a, _b;
        if (this.currentCall) {
            throw new Error('Already in rtmp call');
        }
        const peerId = chatId.toPeerId(true);
        this.dispatchEvent('startedJoining', peerId);
        const ssrc = this.randomSsrc();
        const data = this.getJoinPayload(ssrc);
        const chat = await this.managers.appProfileManager.getChatFull(chatId);
        if (chat._ !== 'channelFull') {
            throw new Error('Not a chat');
        }
        const callId = (_a = chat.call) === null || _a === void 0 ? void 0 : _a.id;
        if (!callId) {
            throw new Error('No call id');
        }
        const call = await this.managers.appGroupCallsManager.getGroupCallFull(callId);
        if (call._ !== 'groupCall') {
            throw new Error('Not a group call');
        }
        const update = await this.managers.appGroupCallsManager.joinGroupCall(callId, data, { type: 'main' });
        const updateData = JSON.parse(update.params.data);
        if (updateData.rtmp !== true) {
            throw new Error('Not an rtmp call');
        }
        this.currentCall = new RtmpCallInstance({
            call,
            inputCall: {
                _: 'inputGroupCall',
                id: call.id,
                access_hash: call.access_hash
            },
            chatId,
            peerId,
            ssrc,
            pip: false,
            admin: Boolean((_b = chat.pFlags) === null || _b === void 0 ? void 0 : _b.can_delete_channel),
            lastKnownTime: '0'
        });
    }
    async leaveCall(discard = false) {
        if (!this.currentCall)
            return;
        const currentCall = this.currentCall;
        this.currentCall = undefined;
        apiManagerProxy.serviceMessagePort.invokeVoid('leaveRtmpCall', [currentCall.call.id, true]);
        await this.managers.appGroupCallsManager.hangUp(currentCall.call.id, discard ? true : currentCall.ssrc);
    }
    async isCurrentCallDead(checkJoined = false, triedRejoin = false) {
        if (!this.currentCall)
            return 'dead';
        const state = await this.managers.appGroupCallsManager.fetchRtmpState(this.currentCall.inputCall);
        if (!checkJoined)
            return state.channels.length === 0 ? 'dead' : 'alive';
        // check if we are joined by trying to fetch a part
        const unified = state.channels.find((it) => it.channel === RTMP_UNIFIED_CHANNEL_ID);
        if (!unified)
            return 'dead';
        try {
            const time = this.currentCall.lastKnownTime === '0' ? unified.last_timestamp_ms : this.currentCall.lastKnownTime;
            await this.managers.appGroupCallsManager.fetchRtmpPart({
                _: 'inputGroupCallStream',
                call: this.currentCall.inputCall,
                video_channel: RTMP_UNIFIED_CHANNEL_ID,
                video_quality: RTMP_UNIFIED_QUALITY,
                scale: unified.scale,
                time_ms: time
            }, state.dcId);
            return 'alive';
        }
        catch (e) {
            if (e.type === 'GROUPCALL_JOIN_MISSING' && !triedRejoin) {
                try {
                    await this.rejoinCall();
                    return await this.isCurrentCallDead(true, true);
                }
                catch (err) {
                    log.error('rejoinCall failed during dead-call check', err);
                }
            }
        }
        return 'dying';
    }
    async rejoinCall() {
        if (!this.currentCall)
            return;
        this.currentCall.ssrc = this.randomSsrc();
        const data = this.getJoinPayload(this.currentCall.ssrc);
        await this.managers.appGroupCallsManager.joinGroupCall(this.currentCall.call.id, data, { type: 'main' });
    }
}
const rtmpCallsController = new RtmpCallsController();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.rtmpCallsController = rtmpCallsController);
export default rtmpCallsController;
