import {gunzipSync, gzipSync} from 'fflate';
import assumeType from '@helpers/assumeType';
import {emojiFromCodePoints} from '@vendor/emoji';
import apiManagerProxy from '@lib/apiManagerProxy';
import callsController from '@lib/calls/callsController';
import CALL_STATE from '@lib/calls/callState';
import P2PEncryptor from '@lib/calls/p2P/p2PEncryptor';
import ByteBuf from '@lib/calls/p2P/byteBuf';
import {isSctpPacket, SctpSignaling} from '@lib/calls/p2P/sctpSignaling';
import backend from '@backend';

export function createWaitingPhoneCall({id, adminId, participantId, date, protocol, isVideo}) {
  return {
    _: 'phoneCallWaiting',
    access_hash: '',
    admin_id: adminId,
    date,
    id,
    participant_id: participantId,
    protocol,
    pFlags: {
      video: isVideo || undefined
    }
  };
}

export function isMigrateConferenceDiscardReason(reason) {
  return reason?._ === 'phoneCallDiscardReasonMigrateConferenceCall';
}

export const signalingMethods = {
  setPhoneCall(phoneCall) {
    this.call = phoneCall;
    const {id} = phoneCall;
    if(this.id !== id) {
      const prevId = this.id;
      this.id = id;
      this.dispatchEvent('id', id, prevId);
    }
  },

  async acceptCall() {
    const canAccept = (await Promise.all(this.dispatchResultableEvent('acceptCallOverride')))[0] ?? true;
    if(this.isClosing || !canAccept) {
      return;
    }
    this.overrideConnectionState(CALL_STATE.EXCHANGING_KEYS);
    const call = this.call;
    const g_a_hash = call.g_a_hash;
    backend.calls.generateDh().then(async(dh) => {
      this.dh = {
        g_a_hash,
        b: dh.a,
        g_b: dh.g_a,
        g_b_hash: dh.g_a_hash,
        p: dh.p
      };
      return backend.calls.acceptCall(this.id, this.protocol, this.dh.g_b);
    }).then(async(phonePhoneCall) => {
      await backend.calls.saveCallState(phonePhoneCall);
    }).catch((err) => {
      this.log.error('accept call error', err);
      this.hangUp('phoneCallDiscardReasonHangup');
    });
  },

  async confirmCall() {
    const {protocol, id, call} = this;
    const dh = this.dh;
    this.overrideConnectionState(CALL_STATE.EXCHANGING_KEYS);
    try {
      const {key, key_fingerprint} = await backend.calls.computeKey(call.g_b, dh.a, dh.p);
      const phonePhoneCall = await backend.calls.confirmCall(id, protocol, dh.g_a, key_fingerprint);
      this.encryptionKey = key;
      await backend.calls.saveCallState(phonePhoneCall);
      this.joinCall();
    } catch(err) {
      this.log.error('confirmCall error', err);
      this.hangUp('phoneCallDiscardReasonHangup');
    }
  },

  joinCall() {
    if(this.joined) {
      return;
    }
    this.log('joinCall');
    this.joined = true;
    void backend.calls.getCallConfig().catch((error) => {
      this.log.warn('getCallConfig', error);
    });
    this.getEmojisFingerprint();
    const call = this.call;
    const {isOutgoing, encryptionKey} = this;
    this.encryptor = new P2PEncryptor(isOutgoing, encryptionKey);
    this.sctp = this.getCustomParam('network_signaling_nosctp') ? undefined : new SctpSignaling();
    const connections = (call.connections || [])
      .filter((connection) => connection._ === 'phoneConnectionWebrtc')
      .map((connection) => ({
        ip: connection.ip,
        ipv6: connection.ipv6,
        port: +connection.port,
        username: connection.username,
        password: connection.password,
        isTurn: !!connection.pFlags.turn,
        isStun: !!connection.pFlags.stun
      }));
    this.joinPhoneCall(connections, !!call.pFlags.video, !!call.pFlags.p2p_allowed).catch((err) => {
      this.log.error('joinPhoneCall error', err);
      this.hangUp('phoneCallDiscardReasonDisconnect');
    });
    // clear the EXCHANGING_KEYS override -> connectionState now follows the p2p engine
    this.overrideConnectionState();
    this.processDecryptQueue();
  },

  async sendCallSignalingData(data) {
    const json = JSON.stringify(data);
    // 13.0.0 (v3): gzip the JSON payload inside the encrypted packet.
    const gzipped = gzipSync(new TextEncoder().encode(json));
    const {bytes} = await this.encryptor.encryptRawPacket(gzipped);
    this.log('sendCallSignalingData', this.id, json);
    if(this.sctp) {
      // wrap the encrypted blob in an SCTP DATA packet (or an INIT during handshake)
      const packet = this.sctp.wrapPayload(ByteBuf.wrap(bytes));
      if(packet) {
        await this.sendSignalingRaw(packet);
      }
      await this.drainSctp();
    } else {
      await this.sendSignalingRaw(bytes);
    }
  },

  async sendSignalingRaw(packet) {
    await backend.calls.sendSignalingData(
      this.id,
      packet instanceof Uint8Array ? packet : new Uint8Array(packet)
    );
  },

  // Flush SCTP control packets (INIT/COOKIE/SACK/heartbeat) produced as a side effect.
  async drainSctp() {
    if(!this.sctp) {
      return;
    }
    for(const packet of this.sctp.drainPackets()) {
      await this.sendSignalingRaw(packet);
    }
  },

  getCustomParam(key) {
    const customParameters = this.call?.custom_parameters;
    if(customParameters?._ !== 'dataJSON') {
      return undefined;
    }
    try {
      return JSON.parse(customParameters.data)?.[key];
    } catch(err) {
      return undefined;
    }
  },

  onUpdate(update) {
    switch(update['@type']) {
      case 'updatePhoneCallConnectionState': {
        if(update.connectionState === 'failed') {
          this.hangUp('phoneCallDiscardReasonDisconnect');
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
          'type': 'output',
          'muted': update.isMuted,
          'lowBattery': update.isBatteryLow,
          'screencastState': update.screencastState === 'active' ? 'active' : 'inactive',
          'videoRotation': update.videoRotation || 0,
          'videoState': update.videoState === 'active' ? 'active' : 'inactive'
        });
        break;
      }
    }
  },

  getEmojisFingerprint() {
    if(this.emojisFingerprint) {
      return this.emojisFingerprint;
    }
    if(this.getEmojisFingerprintPromise) {
      return this.getEmojisFingerprintPromise;
    }
    return this.getEmojisFingerprintPromise = apiManagerProxy.invokeCrypto('get-emojis-fingerprint', this.encryptionKey, this.dh.g_a).then((codePoints) => {
      this.getEmojisFingerprintPromise = undefined;
      return this.emojisFingerprint = codePoints.map((codePoints) => emojiFromCodePoints(codePoints));
    });
  },

  overrideConnectionState(state) {
    this._connectionState = state;
    this.dispatchEvent('state', this.connectionState);
  },

  toggleMuted() {
    return this.toggleStream('audio').then(() => {
      this.dispatchEvent('muted', this.isMuted);
      this.dispatchEvent('mediaState', this.getMediaState('input'));
    });
  },

  async hangUp(discardReason, discardedByOtherParty) {
    if(this.isClosing) {
      return;
    }
    discardReason = typeof (discardReason) === 'string' ? {_: discardReason} : discardReason;
    assumeType(discardReason);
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
      await backend.calls.discardCall(this.id, this.duration, discardReason, hasVideo);
    }
  },

  async processDecryptQueue() {
    const {encryptor} = this;
    if(!encryptor) {
      this.log.warn('got encrypted signaling data before the encryption key');
      return;
    }
    const length = this.decryptQueue.length;
    if(!length) {
      return;
    }
    const queue = this.decryptQueue.slice();
    this.decryptQueue.length = 0;
    for(const data of queue) {
      // a v3 packet may be SCTP-wrapped and carry several encrypted payloads
      const incoming = ByteBuf.wrap(data);
      const bodies = this.sctp && isSctpPacket(incoming) ? this.sctp.receive(incoming) : [incoming];
      for(const body of bodies) {
        const decryptedData = await encryptor.decryptRawPacket(body);
        if(!decryptedData) {
          continue;
        }
        // 13.0.0 (v3): the payload is gzipped (magic 1f 8b); older protocols send it raw
        const payload = decryptedData[0] === 0x1F && decryptedData[1] === 0x8B ?
          gunzipSync(decryptedData) : decryptedData;
        const str = new TextDecoder().decode(payload);
        let signalingData;
        try {
          signalingData = JSON.parse(str);
        } catch(err) {
          this.log.error('wrong signaling data', str);
          this.hangUp('phoneCallDiscardReasonDisconnect');
          callsController.dispatchEvent('incompatible', this.interlocutorUserId);
          continue;
        }
        this.log('[update] updateNewCallSignalingData', signalingData);
        this.processSignalingMessage(signalingData);
      }
    }
    // SCTP receive() may have produced SACK/ACK packets that must go back to the peer
    await this.drainSctp();
  },

  onUpdatePhoneCallSignalingData(data) {
    this.decryptQueue.push(data);
    this.processDecryptQueue();
  }
};
