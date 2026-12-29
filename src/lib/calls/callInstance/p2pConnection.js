import {black, silence} from '@lib/calls/p2P/fallbackMedia';
import {
  buildIceServers,
  getCandidateUfrag,
  getRemoteDescriptionMids,
  getRemoteDescriptionUfrags,
  getStreamTrack,
  hasLiveTrack,
  normalizeCandidateComponent,
  orderMediaContents,
  stopStream,
  summarizeTrack,
  tryAddCandidate
} from '@lib/calls/p2P/utils';

const ICE_CANDIDATE_POOL_SIZE = 10;
const DATA_CHANNEL_ID = 0;

export const p2pConnectionMethods = {
  async joinPhoneCall(connections, shouldStartVideo, isP2p) {
    const {isOutgoing} = this;
    const conn = new RTCPeerConnection({
      iceServers: buildIceServers(connections, isP2p),
      iceTransportPolicy: isP2p ? 'all' : 'relay',
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
      iceCandidatePoolSize: ICE_CANDIDATE_POOL_SIZE
    });
    const audioContext = new AudioContext();
    const silentStream = silence(audioContext);
    const blackVideo = black({width: 640, height: 480});
    const blackPresentation = black({width: 640, height: 480});
    const audioTrack = getStreamTrack(silentStream);
    if(!audioTrack) {
      throw Error('Failed creating phone call placeholder tracks');
    }
    const audioTransceiver = conn.addTransceiver(audioTrack, {
      direction: 'sendrecv',
      streams: [silentStream]
    });
    const dataChannel = isOutgoing ? conn.createDataChannel('data', {
      id: DATA_CHANNEL_ID
    }) : undefined;
    const audio = new Audio();
    audio.autoplay = true;
    this.log('join', {
      isOutgoing,
      shouldStartVideo,
      iceTransportPolicy: isP2p ? 'all' : 'relay',
      iceServers: connections.map((connection) => ({
        isTurn: connection.isTurn,
        isStun: connection.isStun,
        port: connection.port
      }))
    });
    this.p2p = {
      audio,
      audioContext,
      connection: conn,
      isStarting: true,
      handledRemoteExchangeIds: new Set(),
      pendingCandidates: [],
      appliedRemoteExchangeIds: new Set(),
      streams: {
        ownVideo: blackVideo,
        ownAudio: silentStream,
        ownPresentation: blackPresentation
      },
      remoteMediaState: {
        isBatteryLow: false,
        screencastState: 'inactive',
        videoState: 'inactive',
        videoRotation: 0,
        isMuted: true
      },
      blackVideo,
      blackPresentation,
      silence: silentStream,
      dataChannel,
      transceivers: {
        audio: audioTransceiver
      },
      senders: {
        audio: audioTransceiver.sender
      },
      exchangeId: Math.floor(Math.random() * 0xFFFFFFFF)
    };
    conn.onicecandidate = (event) => {
      if(!event.candidate || !this.p2p) {
        return;
      }
      const serializedCandidate = event.candidate.toJSON();
      const sdpString = normalizeCandidateComponent(serializedCandidate.candidate);
      if(!sdpString) {
        return;
      }
      this.sendCallSignalingData({
        '@type': 'Candidates',
        'exchangeId': this.p2p.pendingLocalExchangeId || this.p2p.localCandidateExchangeId,
        'ufrag': serializedCandidate.usernameFragment || undefined,
        'candidates': [{
          sdpString,
          sdpMid: serializedCandidate.sdpMid || undefined,
          sdpMLineIndex: serializedCandidate.sdpMLineIndex ?? undefined,
          usernameFragment: serializedCandidate.usernameFragment || undefined
        }]
      });
    };
    conn.onconnectionstatechange = () => {
      this.log('connection state changed', {
        connectionState: conn.connectionState,
        iceConnectionState: conn.iceConnectionState,
        signalingState: conn.signalingState
      });
      this.onUpdate({
        '@type': 'updatePhoneCallConnectionState',
        'connectionState': conn.connectionState
      });
    };
    conn.ontrack = (event) => {
      if(!this.p2p) {
        return;
      }
      if(conn.iceConnectionState === 'connected' || conn.iceConnectionState === 'completed') {
        this.onUpdate({
          '@type': 'updatePhoneCallConnectionState',
          'connectionState': 'connected'
        });
      }
      const stream = event.streams[0] || new MediaStream([event.track]);
      if(event.track.kind === 'audio') {
        if(event.transceiver !== this.p2p.transceivers.audio) {
          this.p2p.transceivers.remoteAudio = event.transceiver;
        }
        this.p2p.audio.srcObject = stream;
        this.p2p.audio.muted = false;
        this.p2p.audio.setAttribute('playsinline', 'true');
        this.p2p.audio.play().catch((err) => {
          this.log('audio playback failed', {
            error: err instanceof Error ? err.message : String(err)
          });
        });
        event.track.onunmute = () => {
          if(!this.p2p) {
            return;
          }
          this.p2p.audio.srcObject = stream;
          this.p2p.audio.play().catch((err) => {
            this.log('audio playback after unmute failed', {
              error: err instanceof Error ? err.message : String(err)
            });
          });
        };
        this.p2p.streams.audio = stream;
      } else if(event.transceiver === this.p2p.transceivers.remoteVideo || this.isRemoteContentTransceiver(event.transceiver, false)) {
        this.p2p.transceivers.remoteVideo = event.transceiver;
        this.p2p.remoteMediaState.videoState = 'active';
        this.p2p.streams.video = stream;
      } else if(event.transceiver === this.p2p.transceivers.remotePresentation ||
        this.isRemoteContentTransceiver(event.transceiver, true)) {
        this.p2p.transceivers.remotePresentation = event.transceiver;
        this.p2p.remoteMediaState.screencastState = 'active';
        this.p2p.streams.presentation = stream;
      } else {
        this.log('remote video track ignored: unknown transceiver', {
          track: summarizeTrack(event.track),
          mid: event.transceiver.mid
        });
      }
      this.updateStreams();
    };
    conn.oniceconnectionstatechange = () => {
      if(conn.iceConnectionState === 'connected' || conn.iceConnectionState === 'completed') {
        this.onUpdate({
          '@type': 'updatePhoneCallConnectionState',
          'connectionState': 'connected'
        });
      }
      if(!this.p2p || !isOutgoing || conn.iceConnectionState !== 'failed') {
        return;
      }
      this.log('ICE restart requested');
      conn.restartIce();
      void this.sendOffer();
    };
    conn.ondatachannel = (event) => {
      if(event.channel.label === 'data') {
        this.attachDataChannel(event.channel);
      }
    };
    if(dataChannel) {
      this.attachDataChannel(dataChannel);
    }
    await this.toggleStream('audio', true);
    if(shouldStartVideo) {
      await this.toggleStream('video', true);
    }
    if(this.p2p) {
      this.p2p.isStarting = false;
    }
    if(isOutgoing) {
      await this.sendOffer();
    }
  },

  stopPhoneCall() {
    if(!this.p2p) {
      return;
    }
    stopStream(this.p2p.streams.ownVideo);
    stopStream(this.p2p.streams.ownPresentation);
    stopStream(this.p2p.streams.ownAudio);
    stopStream(this.p2p.blackVideo);
    stopStream(this.p2p.blackPresentation);
    stopStream(this.p2p.silence);
    this.p2p.dataChannel?.close();
    this.p2p.connection.close();
    this.p2p.audio.srcObject = new MediaStream();
    this.p2p.audioContext.close().catch(() => {});
    this.p2p = undefined;
  },

  isRemoteContentTransceiver(transceiver, isPresentation) {
    if(!this.p2p || !transceiver.mid) {
      return false;
    }
    const [, mainVideoContent, presentationContent] = orderMediaContents(this.p2p.pendingRemoteNegotiation?.contents || []);
    const content = isPresentation ? presentationContent : mainVideoContent;
    return Boolean(content && this.p2p.pendingRemoteContentMids?.[content.ssrc] === transceiver.mid);
  },

  attachDataChannel(dataChannel) {
    if(!this.p2p) {
      return;
    }
    this.p2p.dataChannel = dataChannel;
    dataChannel.onopen = () => {
      this.sendLocalMediaState();
    };
    dataChannel.onclose = () => undefined;
    dataChannel.onerror = () => {
      this.log('data channel error', {
        id: dataChannel.id,
        readyState: dataChannel.readyState
      });
    };
    dataChannel.onmessage = (event) => {
      if(typeof event.data !== 'string') {
        this.log('data channel non-string message', {
          dataType: typeof event.data
        });
        return;
      }
      let message;
      try {
        message = JSON.parse(event.data);
      } catch(err) {
        this.log('data channel message parse failed', {
          dataLength: event.data.length,
          dataType: typeof event.data,
          error: err instanceof Error ? err.message : String(err)
        });
        return;
      }
      this.enqueueDataChannelSignalingMessage(message).catch((err) => {
        this.log('data channel signaling message failed', {
          error: err instanceof Error ? err.message : String(err),
          messageType: message['@type']
        });
      });
    };
  },

  enqueueDataChannelSignalingMessage(message) {
    this.dataChannelSignalingMessagePromise = this.dataChannelSignalingMessagePromise
      .catch(() => {})
      .then(() => this.processSignalingMessage(message));
    return this.dataChannelSignalingMessagePromise;
  },

  sendLocalMediaState() {
    if(!this.p2p || this.p2p.dataChannel?.readyState !== 'open') {
      return;
    }
    const ownAudioTrack = getStreamTrack(this.p2p.streams.ownAudio);
    const ownVideoTrack = getStreamTrack(this.p2p.streams.ownVideo);
    const ownPresentationTrack = getStreamTrack(this.p2p.streams.ownPresentation);
    const message = {
      '@type': 'MediaState',
      'videoRotation': 0,
      'muted': !ownAudioTrack?.enabled,
      'lowBattery': false,
      'videoState': ownVideoTrack?.enabled ? 'active' : 'inactive',
      'screencastState': ownPresentationTrack?.enabled ? 'active' : 'inactive'
    };
    this.p2p.dataChannel.send(JSON.stringify(message));
  },

  async processSignalingMessage(message) {
    if(!this.p2p || !message) {
      return;
    }
    switch(message['@type']) {
      case 'MediaState': {
        const videoState = message.videoState === 'inactive' && hasLiveTrack(this.p2p.streams.video) ?
          'active' : message.videoState;
        const screencastState = message.screencastState === 'inactive' && hasLiveTrack(this.p2p.streams.presentation) ?
          'active' : message.screencastState;
        this.p2p.remoteMediaState = {
          isMuted: message.muted,
          isBatteryLow: message.lowBattery,
          videoState,
          videoRotation: message.videoRotation,
          screencastState
        };
        this.updateStreams();
        break;
      }
      case 'Candidates': {
        this.log('received ICE candidates', {
          exchangeId: message.exchangeId,
          ufrag: message.ufrag,
          pendingRemoteExchangeId: this.p2p.pendingRemoteNegotiation?.exchangeId,
          remoteDescriptionMids: getRemoteDescriptionMids(this.p2p.connection),
          count: message.candidates.length
        });
        this.p2p.pendingCandidates.push(...message.candidates.map((candidate) => Object.assign({}, candidate, {
          exchangeId: message.exchangeId,
          ufrag: message.ufrag || candidate.usernameFragment
        })));
        await this.commitPendingIceCandidates();
        break;
      }
      case 'InitialSetup': {
        this.p2p.remoteSetup = message;
        await this.applyRemoteNegotiation();
        break;
      }
      case 'NegotiateChannels': {
        if(this.p2p.handledRemoteExchangeIds.has(message.exchangeId)) {
          this.log('ignore duplicate remote negotiation', {
            exchangeId: message.exchangeId
          });
          return;
        }
        if(this.p2p.isApplyingRemoteNegotiation && this.p2p.pendingRemoteNegotiation?.exchangeId === message.exchangeId) {
          this.log('ignore in-flight duplicate remote negotiation', {
            exchangeId: message.exchangeId
          });
          return;
        }
        if(this.p2p.pendingLocalExchangeId && message.exchangeId !== this.p2p.pendingLocalExchangeId) {
          if(this.isOutgoing) {
            this.p2p.queuedRemoteNegotiation = message;
            this.log('queue remote offer until local answer is applied', {
              exchangeId: message.exchangeId,
              pendingLocalExchangeId: this.p2p.pendingLocalExchangeId
            });
            return;
          }
          this.p2p.pendingLocalExchangeId = undefined;
        }
        this.p2p.pendingRemoteNegotiation = message;
        await this.applyRemoteNegotiation();
        break;
      }
    }
  },

  async commitPendingIceCandidates() {
    if(!this.p2p || !this.p2p.pendingCandidates.length) {
      return;
    }
    const {connection, pendingCandidates} = this.p2p;
    const candidatesToAdd = [];
    const queuedCandidates = [];
    pendingCandidates.forEach((candidate) => {
      const decision = this.getCandidateCommitDecision(candidate);
      this.log('ICE candidate routing', {
        decision,
        exchangeId: candidate.exchangeId,
        ufrag: getCandidateUfrag(candidate),
        pendingRemoteExchangeId: this.p2p?.pendingRemoteNegotiation?.exchangeId,
        appliedRemoteExchangeId: this.p2p?.appliedRemoteExchangeId,
        remoteDescriptionMids: getRemoteDescriptionMids(connection)
      });
      if(decision === 'add') {
        candidatesToAdd.push(candidate);
      } else if(decision === 'queue') {
        queuedCandidates.push(candidate);
      }
    });
    this.p2p.pendingCandidates = queuedCandidates;
    await Promise.all(candidatesToAdd.map((candidate) => tryAddCandidate(this.log, connection, candidate)));
  },

  getCandidateCommitDecision(candidate) {
    if(!this.p2p?.connection.remoteDescription) {
      return 'queue';
    }
    const candidateExchangeId = candidate.exchangeId;
    const candidateUfrag = getCandidateUfrag(candidate);
    const remoteUfrags = getRemoteDescriptionUfrags(this.p2p.connection);
    const isCurrentUfrag = !candidateUfrag ||
      remoteUfrags.has(candidateUfrag) ||
      candidateUfrag === this.p2p.appliedRemoteUfrag;
    if(candidateExchangeId) {
      if(this.p2p.appliedRemoteExchangeIds.has(candidateExchangeId)) {
        return isCurrentUfrag ? 'add' : 'drop';
      }
      if(candidateExchangeId === this.p2p.pendingLocalExchangeId ||
        candidateExchangeId === this.p2p.pendingRemoteNegotiation?.exchangeId ||
        candidateExchangeId === this.p2p.queuedRemoteNegotiation?.exchangeId) {
        return 'queue';
      }
      if(this.p2p.handledRemoteExchangeIds.has(candidateExchangeId)) {
        return 'drop';
      }
      return 'queue';
    }
    return isCurrentUfrag ? 'add' : 'queue';
  }
};
