import {MOUNT_CLASS_TO} from '@config/debug';
import EventListenerBase from '@helpers/eventListenerBase';
import RTMP_STATE from '@lib/calls/rtmpState';
import {logger} from '@lib/logger';
import backend, {BACKEND_EVENTS} from '@backend';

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
      if(update.id !== this.currentCall?.call?.id) {
        return;
      }
      if(backend.model.call.isGroupCallDiscarded(update)) {
        this.currentCall = undefined;
        return;
      }
      this.currentCall.call = update;
      this.dispatchEvent('currentCallChanged', this.currentCall);
    };
  }

  construct() {
    backend.events.on(BACKEND_EVENTS.GROUP_CALL_UPDATE, this.onGroupCallUpdate);
  }

  get currentCall() {
    return this._currentCall;
  }

  set currentCall(value) {
    if(this.currentCall === value) {
      return;
    }
    this._currentCall?.cleanup();
    this.dispatchEvent('currentCallChanged', this._currentCall = value);
  }

  async joinCall(chatId) {
    if(this.currentCall) {
      throw new Error('Already in rtmp call');
    }
    const peerId = chatId.toPeerId(true);
    this.dispatchEvent('startedJoining', peerId);
    const joined = await backend.calls.joinLivestream({peerId});
    this.currentCall = new RtmpCallInstance({
      call: joined.call,
      inputCall: joined.ref,
      chatId,
      peerId: joined.peerId ?? peerId,
      pip: false,
      admin: joined.isAdmin
    });
  }

  async leaveCall(discard = false) {
    if(!this.currentCall) {
      return;
    }
    const currentCall = this.currentCall;
    this.currentCall = undefined;
    await backend.calls.leaveLivestream({
      callId: currentCall.call.id,
      discard
    });
  }

  async isCurrentCallDead(checkJoined = false) {
    if(!this.currentCall) {
      return 'dead';
    }
    try {
      const state = await backend.calls.getLivestreamState({
        callId: this.currentCall.call.id,
        checkJoined
      });
      return state.status;
    } catch(err) {
      log.error('getLivestreamState failed', err);
      return 'dying';
    }
  }

  async rejoinCall() {
    if(!this.currentCall) {
      return;
    }
    await backend.calls.joinLivestream({
      callId: this.currentCall.call.id,
      rejoin: true
    });
  }

  getStreamUrl() {
    if(!this.currentCall) {
      return '';
    }
    return backend.calls.getLivestreamUrl({callId: this.currentCall.call.id});
  }
}

const rtmpCallsController = new RtmpCallsController();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.rtmpCallsController = rtmpCallsController);
export default rtmpCallsController;
