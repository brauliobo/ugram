import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import GroupCallConnectionInstance from '@lib/calls/groupCallConnectionInstance';
import getScreenConstraints from '@lib/calls/helpers/getScreenConstraints';
import getScreenStream from '@lib/calls/helpers/getScreenStream';
import getStream from '@lib/calls/helpers/getStream';
import getVideoConstraints from '@lib/calls/helpers/getVideoConstraints';
import stopTrack from '@lib/calls/helpers/stopTrack';
import StreamManager from '@lib/calls/streamManager';
import {makeSsrcFromParticipant, makeSsrcsFromParticipant} from '@lib/calls/groupCallsController';
import backend, {BACKEND_EVENTS} from '@backend';
import {PeerRefKind} from '@backend/model';
import {NULL_PEER_ID} from '@backend/constants';

export const mediaAndParticipantsMethods = {
  // Provider owns the 5 s SSRC liveness check and emits GROUP_CALL_REJOIN_NEEDED.
  startSsrcRecovery() {
    if(this.stopLivenessWatch || this.isClosing) {
      return;
    }
    this.unsubRejoinNeeded = backend.events.on(BACKEND_EVENTS.GROUP_CALL_REJOIN_NEEDED, ({callId, missing}) => {
      if(callId !== this.id || this.isClosing || this.ssrcRejoinInFlight) {
        return;
      }
      if(!this.onSsrcRecovery) {
        return;
      }
      this.ssrcRejoinInFlight = true;
      void Promise.resolve(this.onSsrcRecovery(missing)).catch((error) => {
        this.log.warn('group call rejoin recovery failed', error);
      }).finally(() => {
        if(!this.isClosing) {
          this.ssrcRejoinInFlight = false;
        }
      });
    });
    this.stopLivenessWatch = backend.calls.watchGroupLiveness({
      callId: this.id,
      getActiveSources: () => this.getActiveSsrcs(),
      isReady: () => !this.isClosing && this.connectionState === 'connected'
    });
  },

  stopSsrcRecovery() {
    if(this.stopLivenessWatch) {
      this.stopLivenessWatch();
      this.stopLivenessWatch = undefined;
    }
    if(this.unsubRejoinNeeded) {
      this.unsubRejoinNeeded();
      this.unsubRejoinNeeded = undefined;
    }
  },

  getActiveSsrcs() {
    const sources = [];
    for(const type of ['main', 'presentation']) {
      const source = this.connections[type] && this.connections[type].sources.audio && this.connections[type].sources.audio.source;
      if(source !== undefined && source !== null) {
        sources.push(source >>> 0);
      }
    }
    return [...new Set(sources)];
  },

  pinSource(source) {
    indexOfAndSplice(this.pinnedSources, source);
    this.pinnedSources.push(source);
    this.dispatchPinnedThrottled();
  },

  unpinSource(source) {
    this.hadAutoPinnedSources.delete(source);
    indexOfAndSplice(this.pinnedSources, source);
    this.dispatchPinnedThrottled();
  },

  unpinAll() {
    this.pinnedSources.length = 0;
    this.dispatchPinnedThrottled();
  },

  async getParticipantByPeerId(peerId) {
    return NULL_PEER_ID === peerId ? this.participant : (await this.participants).get(peerId);
  },

  toggleMuted() {
    return this.requestAudioSource(true).then(() => this.changeUserMuted(NULL_PEER_ID));
  },

  async changeUserMuted(peerId, muted) {
    const participant = await this.getParticipantByPeerId(peerId);
    if(NULL_PEER_ID === peerId && backend.model.call.canParticipantSelfUnmute(participant)) {
      muted = muted === undefined ? !backend.model.call.isParticipantMuted(participant) : muted;
    }
    return this.editParticipant(participant, {muted});
  },

  getVideoElementFromParticipantByType(participant, type) {
    let source;
    if(backend.model.call.isParticipantSelf(participant)) {
      const connectionType = type === 'video' ? 'main' : 'presentation';
      source = connectionType;
    } else {
      const codec = participant[type];
      source = codec.source_groups[0].sources[0];
    }
    const element = this.getElement(source);
    if(!element) {
      return;
    }
    const clone = element.cloneNode();
    clone.srcObject = element.srcObject;
    return {video: clone, source};
  },

  createConnectionInstance(options) {
    return this.connections[options.type] = new GroupCallConnectionInstance(Object.assign({
      groupCall: this,
      log: this.log.bindPrefix(options.type)
    }, options));
  },

  changeRaiseHand(raise) {
    return this.editParticipant(this.participant, {raiseHand: raise});
  },

  async startScreenSharingInternal() {
    let stream;
    try {
      stream = await getScreenStream(getScreenConstraints());
    } catch(err) {
      if(err?.name === 'NotAllowedError') {
        return;
      }
      this.log.error('start screen sharing error', err);
      throw err;
    }
    let connectionInstance;
    try {
      const type = 'presentation';
      if(this.isClosing) {
        stream.getTracks().forEach((t) => stopTrack(t));
        return;
      }
      const streamManager = new StreamManager();
      connectionInstance = this.createConnectionInstance({
        streamManager,
        type,
        options: {
          type
        }
      });
      const connection = connectionInstance.createPeerConnection();
      connection.addEventListener('negotiationneeded', () => {
        connectionInstance.negotiate();
      });
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        if(this.connections.presentation) { // maybe user has stopped screensharing through browser's ui
          this.stopScreenSharing();
        }
      }, {once: true});
      connectionInstance.createDescription();
      connectionInstance.addInputVideoStream(stream);
    } catch(err) {
      stream.getTracks().forEach((t) => stopTrack(t));
      if(connectionInstance) {
        delete this.connections.presentation;
        connectionInstance.closeConnectionAndStream(true);
      }
      this.log.error('start screen sharing error', err);
      throw err;
    }
  },

  startScreenSharing() {
    return this.startScreenSharingPromise ??= this.startScreenSharingInternal().finally(() => {
      this.startScreenSharingPromise = undefined;
    });
  },

  stopScreenSharing() {
    const connectionInstance = this.connections.presentation;
    if(!connectionInstance) {
      return Promise.resolve();
    }
    delete this.connections.presentation;
    this.unpinSource('presentation');
    connectionInstance.closeConnectionAndStream(true);
    return backend.calls.leavePresentation({callId: this.id});
  },

  toggleScreenSharing() {
    if(this.isSharingScreen) {
      return this.stopScreenSharing();
    }
    return this.startScreenSharing();
  },

  async startVideoSharingInternal() {
    const constraints = {
      video: getVideoConstraints()
    };
    let stream;
    let addedToConnection;
    const connectionInstance = this.connections.main;
    try {
      stream = await getStream(constraints, false);
      if(this.isClosing) {
        stream.getTracks().forEach((t) => stopTrack(t));
        return;
      }
      connectionInstance.addInputVideoStream(stream);
      addedToConnection = true;
      await this.editParticipant(this.participant, {
        videoPaused: false,
        videoStopped: false
      });
    } catch(err) {
      if(stream) {
        stream.getTracks().forEach((t) => {
          stopTrack(t);
          if(addedToConnection) {
            connectionInstance.streamManager.removeTrack(t);
          }
        });
        if(addedToConnection) {
          connectionInstance.streamManager.appendToConference(connectionInstance.description);
        }
      }
      this.log.error('startVideoSharing error', err, constraints);
      throw err;
    }
  },

  startVideoSharing() {
    return this.startVideoSharingPromise ??= this.startVideoSharingInternal().finally(() => {
      this.startVideoSharingPromise = undefined;
    });
  },

  async stopVideoSharing() {
    const connectionInstance = this.connections.main;
    const track = connectionInstance.streamManager.inputStream.getVideoTracks()[0];
    if(!track) {
      return;
    }
    stopTrack(track);
    connectionInstance.streamManager.removeTrack(track);
    connectionInstance.streamManager.appendToConference(connectionInstance.description); // clear sender track
    await this.editParticipant(this.participant, {
      videoStopped: true
    });
  },

  toggleVideoSharing() {
    if(this.isSharingVideo) {
      return this.stopVideoSharing();
    }
    return this.startVideoSharing();
  },

  replaceSenderTrack(kind, oldTrack, newTrack) {
    for(const type in this.connections) {
      const connectionInstance = this.connections[type];
      const connection = connectionInstance?.connection;
      if(!connection) {
        continue;
      }
      for(const sender of connection.getSenders()) {
        if(sender.track === oldTrack) {
          sender.replaceTrack(newTrack).catch((err) => this.log?.warn?.('replaceSenderTrack', err));
        }
      }
    }
  },

  async hangUp(discard = false, rejoin = false, isDiscarded = false) {
    let source;
    try {
      source = this.connections.main.sources.audio.source;
    } catch(err) {
      source = 0;
    }
    for(const type in this.connections) {
      const connection = this.connections[type];
      connection.closeConnectionAndStream(!rejoin);
    }
    this.dispatchEvent('state', this.state);
    if(isDiscarded) {
      return;
    }
    if(!rejoin) {
      const d = discard || source;
      await backend.calls.hangUp(this.id, d);
    }
  },

  async editParticipant(participant, options) {
    if(!Object.keys(options).length) {
      return;
    }
    const nextOptions = Object.assign({}, options);
    let isUpdatingMeInCurrentCall = false;
    if(participant) {
      const isSelf = backend.model.call.isParticipantSelf(participant);
      const canSelfUnmute = backend.model.call.canParticipantSelfUnmute(participant);
      isUpdatingMeInCurrentCall = isSelf;
      if(isUpdatingMeInCurrentCall) {
        if(nextOptions.muted !== undefined && !this.isSharingAudio) {
          delete nextOptions.muted;
          if(!Object.keys(nextOptions).length) {
            return;
          }
        }
        const willBeMuted = nextOptions.muted !== undefined ?
          (nextOptions.muted || !canSelfUnmute) :
          backend.model.call.isParticipantMuted(participant);
        if(!willBeMuted && canSelfUnmute) {
          this.setMuted(false);
        }
      }
    }
    const promise = backend.calls.updateParticipant({
      callId: this.id,
      participant,
      options: nextOptions,
      selfVideoSource: isUpdatingMeInCurrentCall ? this.connections.main?.sources?.video : undefined
    });
    if(isUpdatingMeInCurrentCall) {
      this.dispatchEvent('state', this.state);
    }
    return promise;
  },

  onParticipantUpdate(participant, doNotDispatchParticipantUpdate) {
    const connectionInstance = this.connections.main;
    const {connection, description} = connectionInstance;
    const peerId = backend.model.peer.peerId(participant.peer);
    const hasLeft = backend.model.call.isParticipantLeft(participant);
    const isSelf = backend.model.call.isParticipantSelf(participant);
    const oldSsrcs = this.participantsSsrcs.get(peerId) || [];
    if(participant.presentation && !hasLeft) {
      const {source} = makeSsrcFromParticipant(participant, 'video', participant.presentation.source_groups, participant.presentation.endpoint);
      if(!this.hadAutoPinnedSources.has(source)) {
        this.hadAutoPinnedSources.add(source);
        this.pinSource(isSelf ? 'presentation' : source);
      }
    }
    if(isSelf) {
      this.participant = participant;
      if(connectionInstance.sources.audio.source !== participant.source) {
        this.hangUp();
      }
      let mute = false;
      if(!backend.model.call.canParticipantSelfUnmute(participant)) {
        this.stopScreenSharing();
        this.stopVideoSharing();
        mute = true;
      } else if(backend.model.call.isParticipantMuted(participant)) {
        mute = true;
      }
      if(mute) {
        this.setMuted(true);
      }
      if(doNotDispatchParticipantUpdate !== peerId) {
        this.dispatchEvent('state', this.state);
      }
      return;
    }
    const ssrcs = hasLeft ? [] : makeSsrcsFromParticipant(participant);
    if(!hasLeft) {
      this.participantsSsrcs.set(peerId, ssrcs);
    } else {
      this.participantsSsrcs.delete(peerId);
    }
    if(this.e2e && backend.model.peer.refKind(participant.peer) === PeerRefKind.USER) {
      const userId = BigInt(participant.peer.user_id);
      if(hasLeft) {
        let changed = false;
        for(const ssrc of oldSsrcs) {
          if(ssrc.source && this.e2eUserBySsrc.delete(ssrc.source >>> 0)) {
            changed = true;
          }
        }
        if(changed) {
          this.syncSsrcMapToWorker();
        }
      } else {
        for(const ssrc of ssrcs) {
          if(ssrc.source) {
            this.registerE2eUserSsrc(userId, ssrc.source);
          }
        }
      }
    }
    const modifiedTypes = new Set();
    oldSsrcs.forEach((oldSsrc) => {
      const oldSource = oldSsrc.source;
      const newSsrc = ssrcs.find((ssrc) => ssrc.source === oldSource);
      if(!newSsrc) {
        this.unpinSource(oldSource);
        const oldEntry = description.getEntryBySource(oldSource);
        if(oldEntry && oldEntry.direction !== 'inactive') {
          oldEntry.setDirection('inactive');
          modifiedTypes.add(oldEntry.type);
        }
      }
    });
    ssrcs.forEach((ssrc) => {
      let entry = description.getEntryBySource(ssrc.source);
      if(entry) {
        if(entry.direction === 'inactive') {
          entry.setDirection(entry.originalDirection);
          modifiedTypes.add(entry.type);
        }
        return;
      }
      entry = description.createEntry(ssrc.type);
      description.setEntrySource(entry, ssrc.sourceGroups || ssrc.source);
      description.setEntryPeerId(entry, peerId);
      ssrc.type === 'video' && entry.setEndpoint(ssrc.endpoint);
      entry.createTransceiver(connection, {direction: 'recvonly'});
      this.attachE2eRecvTransform(entry.transceiver.receiver, entry.type === 'video' ? 'video' : 'audio');
      modifiedTypes.add(entry.type);
    });
    if(modifiedTypes.size) {
      if(modifiedTypes.has('video')) {
        connectionInstance.updateConstraints = true;
      }
      connectionInstance.negotiateThrottled();
    }
  }
};
