/*
 * 1-on-1 phone call. CallInstance owns the neutral WebRTC P2P engine
 * (RTCPeerConnection, ICE, SDP negotiation, media streams) and delegates
 * all signaling intents to backend.calls.*.
 */
import ctx from '@environment/ctx';
import safeAssign from '@helpers/object/safeAssign';
import {logger} from '@lib/logger';
import CallInstanceBase from '@lib/calls/callInstanceBase';
import CALL_STATE from '@lib/calls/callState';
import {GROUP_CALL_AMPLITUDE_ANALYSE_INTERVAL_MS} from '@lib/calls/constants';
import StreamManager from '@lib/calls/streamManager';
import {mediaDeviceMethods} from '@lib/calls/callInstance/mediaDevices';
import {p2pConnectionMethods} from '@lib/calls/callInstance/p2pConnection';
import {p2pNegotiationMethods} from '@lib/calls/callInstance/p2pNegotiation';
import backend from '@backend';

export default class CallInstance extends CallInstanceBase {
  constructor(options) {
    super();
    this.log = logger('CALL');
    safeAssign(this, options);
    this.createdAt = Date.now();
    this.joined = false;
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
      void this.hangUp(reason);
    }, timeout);
  }

  clearHangUpTimeout() {
    if(this.hangUpTimeout !== undefined) {
      clearTimeout(this.hangUpTimeout);
      this.hangUpTimeout = undefined;
    }
  }

  overrideConnectionState(state) {
    this._connectionState = state;
    this.dispatchEvent('state', this.connectionState);
  }

  async acceptCall() {
    const canAccept = (await Promise.all(this.dispatchResultableEvent('acceptCallOverride')))[0] ?? true;
    if(this.isClosing || !canAccept) {
      return;
    }
    this.overrideConnectionState(CALL_STATE.EXCHANGING_KEYS);
    try {
      await backend.calls.accept({callId: this.id});
    } catch(err) {
      this.log.error('accept call error', err);
      await this.hangUp('hangup');
    }
  }

  onCallReady(mediaConfig = {}) {
    if(this.joined || this.isClosing) {
      return;
    }
    this.log('onCallReady');
    this.joined = true;
    if(backend.supports('calls.e2e')) {
      void this.getEmojisFingerprint();
    }
    const connections = mediaConfig.connections || [];
    const shouldStartVideo = !!mediaConfig.initialVideo;
    const isP2p = mediaConfig.iceTransportPolicy !== 'relay';
    this.joinPhoneCall(connections, shouldStartVideo, isP2p).catch((err) => {
      this.log.error('joinPhoneCall error', err);
      void this.hangUp('disconnect');
    });
    // clear the EXCHANGING_KEYS override -> connectionState now follows the p2p engine
    this.overrideConnectionState();
  }

  onCallSignal(signal) {
    this.processSignalingMessage(signal);
  }

  async sendCallSignalingData(signal) {
    await backend.calls.sendSignal({callId: this.id, signal});
  }

  getEmojisFingerprint() {
    if(this.emojisFingerprint) {
      return this.emojisFingerprint;
    }
    if(this.getEmojisFingerprintPromise) {
      return this.getEmojisFingerprintPromise;
    }
    if(!backend.supports('calls.e2e')) {
      return Promise.resolve(undefined);
    }
    return this.getEmojisFingerprintPromise = Promise.resolve(
      backend.calls.getVerificationEmojis({callId: this.id})
    ).then((emojis) => {
      this.getEmojisFingerprintPromise = undefined;
      if(emojis) {
        this.emojisFingerprint = emojis;
      }
      return emojis;
    });
  }

  toggleMuted() {
    return this.toggleStream('audio').then(() => {
      this.dispatchEvent('muted', this.isMuted);
      this.dispatchEvent('mediaState', this.getMediaState('input'));
    });
  }

  onUpdate(update) {
    switch(update['@type']) {
      case 'updatePhoneCallConnectionState': {
        if(update.connectionState === 'failed') {
          void this.hangUp('disconnect');
          this.p2pConnectionState = update.connectionState;
          break;
        }
        this.p2pConnectionState = update.connectionState;
        if(update.connectionState === 'connected' && this.connectedAt === undefined) {
          this.connectedAt = Date.now();
        }
        // a live engine state supersedes the EXCHANGING_KEYS override
        this._connectionState = undefined;
        this.dispatchEvent('state', this.connectionState);
        break;
      }
      case 'updatePhoneCallMediaState': {
        this.setMediaState({
          '@type': 'MediaState',
          type: 'output',
          muted: update.isMuted,
          lowBattery: update.isBatteryLow,
          screencastState: update.screencastState === 'active' ? 'active' : 'inactive',
          videoRotation: update.videoRotation || 0,
          videoState: update.videoState === 'active' ? 'active' : 'inactive'
        });
        break;
      }
    }
  }

  async hangUp(discardReason = 'hangup', discardedByOtherParty = false) {
    if(this.isClosing) {
      return;
    }
    this.discardReason = discardReason;
    this.log('hangUp', discardReason);
    const hasVideo = this.isSharingVideo || this.isSharingScreen;
    this.overrideConnectionState(CALL_STATE.CLOSED);
    try {
      this.stopPhoneCall();
    } catch(err) {
      this.log.error('stopPhoneCall error', err);
    }
    if(discardReason && !discardedByOtherParty) {
      await backend.calls.end({
        callId: this.id,
        reason: discardReason,
        duration: this.duration,
        hadVideo: hasVideo
      });
    }
  }
}

Object.assign(
  CallInstance.prototype,
  mediaDeviceMethods,
  p2pConnectionMethods,
  p2pNegotiationMethods
);
