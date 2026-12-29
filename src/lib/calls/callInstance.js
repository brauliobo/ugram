/*
 * 1-on-1 phone call. CallInstance owns the call lifecycle (DH key exchange,
 * accept/confirm, signaling transport) and the tgcalls v2 (13.0.0) P2P engine:
 * RTCPeerConnection setup, ICE, SDP negotiation and media streams.
 */
import ctx from '@environment/ctx';
import safeAssign from '@helpers/object/safeAssign';
import {logger} from '@lib/logger';
import CallInstanceBase from '@lib/calls/callInstanceBase';
import CALL_STATE from '@lib/calls/callState';
import {GROUP_CALL_AMPLITUDE_ANALYSE_INTERVAL_MS} from '@lib/calls/constants';
import getCallProtocol from '@lib/calls/p2P/getCallProtocol';
import StreamManager from '@lib/calls/streamManager';
import {mediaDeviceMethods} from '@lib/calls/callInstance/mediaDevices';
import {signalingMethods} from '@lib/calls/callInstance/signaling';
import {p2pConnectionMethods} from '@lib/calls/callInstance/p2pConnection';
import {p2pNegotiationMethods} from '@lib/calls/callInstance/p2pNegotiation';

export default class CallInstance extends CallInstanceBase {
  constructor(options) {
    super();
    this.log = logger('CALL');
    if(!this.protocol) {
      this.protocol = getCallProtocol();
    }
    safeAssign(this, options);
    this.createdAt = Date.now();
    this.joined = false;
    this.decryptQueue = [];
    this.dataChannelSignalingMessagePromise = Promise.resolve();
    this.videoElements = new Map();
    this.streamManager = new StreamManager(GROUP_CALL_AMPLITUDE_ANALYSE_INTERVAL_MS);
    this.addEventListener('state', (state) => {
      this.log('state', CALL_STATE[state]);
      if(state === CALL_STATE.CLOSED) {
        this.cleanup();
      }
    });
  }

  get connectionState() {
    if(this._connectionState !== undefined) {
      return this._connectionState;
    }
    switch(this.p2pConnectionState) {
      case 'connected':
        return CALL_STATE.CONNECTED;
      case 'failed':
      case 'closed':
        return CALL_STATE.CLOSED;
      default:
        return CALL_STATE.CONNECTING;
    }
  }

  getDebugInfo() {
    const connection = this.p2p?.connection;
    return JSON.stringify({
      call: String(this.id),
      connectionState: this.connectionState,
      p2pConnectionState: this.p2pConnectionState,
      iceConnectionState: connection?.iceConnectionState,
      signalingState: connection?.signalingState,
      connectedAt: this.connectedAt,
      duration: this.duration,
      video: this.isSharingVideo,
      screen: this.isSharingScreen,
      muted: this.isMuted
    });
  }

  get sortIndex() {
    const connectionState = this.connectionState;
    const state = CALL_STATE.CLOSED - connectionState + 1;
    let index = state * 10000000000000;
    index += 2147483647000 - (connectionState === CALL_STATE.PENDING && this.isOutgoing ? 0 : this.createdAt);
    return index;
  }

  // The P2P engine owns the RTCPeerConnection — there is no LocalConferenceDescription.
  get description() {
    return undefined;
  }

  // Media is acquired by the P2P engine; skip CallInstanceBase's stream pre-prompt.
  requestInputSource() {
    return Promise.resolve();
  }

  get isSharingVideo() {
    return this.getOwnTrackEnabled('video');
  }

  get isSharingScreen() {
    return this.getOwnTrackEnabled('presentation');
  }

  get isMuted() {
    return !this.getOwnTrackEnabled('audio');
  }

  get isClosing() {
    const {connectionState} = this;
    return connectionState === CALL_STATE.CLOSING || connectionState === CALL_STATE.CLOSED;
  }

  get duration() {
    return this.connectedAt !== undefined ? (Date.now() - this.connectedAt) / 1000 | 0 : 0;
  }

  setHangUpTimeout(timeout, reason) {
    this.clearHangUpTimeout();
    this.hangUpTimeout = ctx.setTimeout(() => {
      this.hangUpTimeout = undefined;
      this.hangUp(reason);
    }, timeout);
  }

  clearHangUpTimeout() {
    if(this.hangUpTimeout !== undefined) {
      clearTimeout(this.hangUpTimeout);
      this.hangUpTimeout = undefined;
    }
  }
}

Object.assign(
  CallInstance.prototype,
  mediaDeviceMethods,
  signalingMethods,
  p2pConnectionMethods,
  p2pNegotiationMethods
);
