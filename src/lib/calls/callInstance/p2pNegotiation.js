import {
  buildSsrc,
  filterRemoteVideoPayloadTypes,
  getDefaultAudioPayloadTypes,
  getDefaultVideoPayloadTypes,
  getStreamTrack,
  hasLiveTrack,
  orderMediaContents,
  parseInitialSetup,
  parseMediaContent,
  parseMediaContentMids,
  parseMediaContents,
  payloadTypeToConference,
  summarizeContents,
  summarizeTrack,
  validateRemoteAnswerSdp
} from '@lib/calls/p2P/utils';
import {
  getSdpDirection,
  getSdpPort,
  parseBundleMids,
  parseExtmaps,
  parsePayloadTypes,
  parseSdpSections,
  summarizeSdp
} from '@lib/calls/p2P/sdpCommon';
import {SDPBuilder} from '@lib/calls/sdpBuilder';

const DEFAULT_AUDIO_MID = '0';
const DEFAULT_VIDEO_MID = '1';
const DEFAULT_PRESENTATION_MID = '2';
const DEFAULT_DATA_MID = '3';

export const p2pNegotiationMethods = {
  getMediaMids() {
    if(!this.p2p) {
      return {
        audio: DEFAULT_AUDIO_MID,
        video: DEFAULT_VIDEO_MID,
        presentation: DEFAULT_PRESENTATION_MID,
        data: DEFAULT_DATA_MID
      };
    }
    const localDescriptionSdp = this.p2p.connection.localDescription?.sdp;
    const localDataMid = localDescriptionSdp ?
      parseSdpSections(localDescriptionSdp).find((section) => section.kind === 'application')?.mid :
      undefined;
    return {
      audio: this.p2p.transceivers.audio.mid || DEFAULT_AUDIO_MID,
      video: this.p2p.transceivers.video?.mid || DEFAULT_VIDEO_MID,
      presentation: this.p2p.transceivers.presentation?.mid || DEFAULT_PRESENTATION_MID,
      data: localDataMid || DEFAULT_DATA_MID
    };
  },

  sendLocalDescription(description, exchangeId) {
    if(!this.p2p || !description?.sdp) {
      return;
    }
    const contents = parseMediaContents(description.sdp, this.getMediaMids(), this.getActiveLocalMedia());
    const localExchangeId = exchangeId || String(++this.p2p.exchangeId);
    if(description.type === 'offer') {
      this.p2p.pendingLocalContentMids = parseMediaContentMids(description.sdp, contents);
    }
    this.p2p.localCandidateExchangeId = localExchangeId;
    this.log('send local negotiation', {
      exchangeId: localExchangeId,
      type: description.type,
      signalingState: this.p2p.connection.signalingState,
      contents: summarizeContents(contents),
      contentMids: this.p2p.pendingLocalContentMids,
      sdp: summarizeSdp(description.sdp),
      transceivers: this.summarizeTransceivers()
    });
    this.sendLocalSetup(description);
    this.p2p.pendingLocalExchangeId = localExchangeId;
    this.sendCallSignalingData({
      '@type': 'NegotiateChannels',
      'exchangeId': localExchangeId,
      contents
    });
  },

  sendLocalMediaOffer() {
    if(!this.p2p?.connection.localDescription?.sdp) {
      return;
    }
    const {localDescription} = this.p2p.connection;
    const contents = parseMediaContents(localDescription.sdp, this.getMediaMids(), this.getActiveLocalMedia());
    if(!contents.length) {
      return;
    }
    const exchangeId = String(++this.p2p.exchangeId);
    this.p2p.pendingLocalExchangeId = exchangeId;
    this.p2p.localCandidateExchangeId = exchangeId;
    this.p2p.pendingLocalContentMids = parseMediaContentMids(localDescription.sdp, contents);
    this.log('send local media negotiation', {
      exchangeId,
      type: localDescription.type,
      contents: summarizeContents(contents),
      contentMids: this.p2p.pendingLocalContentMids,
      sdp: summarizeSdp(localDescription.sdp),
      transceivers: this.summarizeTransceivers()
    });
    this.sendCallSignalingData({
      '@type': 'NegotiateChannels',
      exchangeId,
      contents
    });
  },

  async sendOffer() {
    if(!this.p2p || this.p2p.isMakingOffer || this.p2p.connection.signalingState === 'closed') {
      return;
    }
    const {connection} = this.p2p;
    this.p2p.isMakingOffer = true;
    this.log('create offer', {
      signalingState: connection.signalingState,
      transceivers: this.summarizeTransceivers()
    });
    try {
      const offer = await connection.createOffer();
      if(!this.p2p) {
        return;
      }
      const exchangeId = String(++this.p2p.exchangeId);
      this.p2p.localCandidateExchangeId = exchangeId;
      await connection.setLocalDescription(offer);
      this.sendLocalDescription(connection.localDescription || undefined, exchangeId);
    } catch(err) {
      this.log('create offer failed', {
        signalingState: connection.signalingState
      });
    } finally {
      if(this.p2p) {
        this.p2p.isMakingOffer = false;
      }
    }
  },

  async applyRemoteNegotiation() {
    if(!this.p2p || !this.p2p.remoteSetup || !this.p2p.pendingRemoteNegotiation?.contents.length) {
      return;
    }
    if(this.p2p.isApplyingRemoteNegotiation) {
      this.log('remote negotiation already applying', {
        exchangeId: this.p2p.pendingRemoteNegotiation.exchangeId
      });
      return;
    }
    const {connection, remoteSetup, pendingLocalExchangeId, pendingRemoteNegotiation} = this.p2p;
    const isAnswer = pendingRemoteNegotiation.exchangeId === pendingLocalExchangeId;
    if(isAnswer && connection.signalingState !== 'have-local-offer') {
      this.log('apply logical remote answer', {
        exchangeId: pendingRemoteNegotiation.exchangeId,
        signalingState: connection.signalingState,
        contents: summarizeContents(pendingRemoteNegotiation.contents)
      });
      this.p2p.pendingLocalExchangeId = undefined;
      this.p2p.pendingLocalContentMids = undefined;
      this.p2p.handledRemoteExchangeIds.add(pendingRemoteNegotiation.exchangeId);
      this.p2p.pendingRemoteNegotiation = undefined;
      return;
    }
    if(!isAnswer) {
      this.prepareTransceiversForRemoteOffer(pendingRemoteNegotiation.contents);
      this.p2p.pendingRemoteContentMids = this.buildRemoteContentMids(pendingRemoteNegotiation.contents);
    }
    const sdp = this.buildRemoteSdp(remoteSetup, pendingRemoteNegotiation.contents, isAnswer);
    this.log('apply remote negotiation', {
      exchangeId: pendingRemoteNegotiation.exchangeId,
      type: isAnswer ? 'answer' : 'offer',
      signalingState: connection.signalingState,
      contents: summarizeContents(pendingRemoteNegotiation.contents),
      sdp: summarizeSdp(sdp),
      transceivers: this.summarizeTransceivers()
    });
    this.p2p.isApplyingRemoteNegotiation = true;
    try {
      if(!isAnswer && connection.signalingState === 'have-local-offer' && !this.isOutgoing) {
        this.log('rollback local offer for remote offer glare', {
          exchangeId: pendingRemoteNegotiation.exchangeId
        });
        await connection.setLocalDescription({type: 'rollback'});
        this.p2p.pendingLocalExchangeId = undefined;
      }
      if(isAnswer && connection.signalingState !== 'have-local-offer') {
        this.log('ignore remote answer in wrong signaling state', {
          exchangeId: pendingRemoteNegotiation.exchangeId,
          signalingState: connection.signalingState
        });
        return;
      }
      if(!isAnswer && connection.signalingState !== 'stable') {
        this.log('ignore remote offer in wrong signaling state', {
          exchangeId: pendingRemoteNegotiation.exchangeId,
          signalingState: connection.signalingState
        });
        return;
      }
      if(!isAnswer) {
        this.log('prepared transceivers for remote offer', {
          exchangeId: pendingRemoteNegotiation.exchangeId,
          transceivers: this.summarizeTransceivers()
        });
      }
      if(isAnswer) {
        validateRemoteAnswerSdp(this.log, connection.localDescription?.sdp, sdp);
      }
      await connection.setRemoteDescription({type: isAnswer ? 'answer' : 'offer', sdp});
      this.p2p.appliedRemoteExchangeId = pendingRemoteNegotiation.exchangeId;
      this.p2p.appliedRemoteExchangeIds.add(pendingRemoteNegotiation.exchangeId);
      this.p2p.appliedRemoteUfrag = remoteSetup.ufrag;
      this.log('remote description applied', {
        exchangeId: pendingRemoteNegotiation.exchangeId,
        type: isAnswer ? 'answer' : 'offer',
        ufrag: remoteSetup.ufrag,
        signalingState: connection.signalingState,
        transceivers: this.summarizeTransceivers()
      });
      if(!isAnswer) {
        this.updateRemoteMediaStateFromOffer(pendingRemoteNegotiation.contents);
        await this.bindLocalAudioToSharedRemoteOffer();
      }
      await this.commitPendingIceCandidates();
      if(isAnswer) {
        this.p2p.pendingLocalExchangeId = undefined;
        this.p2p.pendingLocalContentMids = undefined;
      } else {
        const answer = await connection.createAnswer();
        if(!this.p2p) {
          return;
        }
        this.p2p.localCandidateExchangeId = pendingRemoteNegotiation.exchangeId;
        await connection.setLocalDescription(answer);
        const localDescription = connection.localDescription || undefined;
        const contents = localDescription?.sdp ?
          this.parseAnswerContents(localDescription.sdp, pendingRemoteNegotiation.contents, this.getMediaMids()) : [];
        this.updateRemoteMediaStateFromOffer(contents);
        this.log('send local answer negotiation', {
          exchangeId: pendingRemoteNegotiation.exchangeId,
          contents: summarizeContents(contents),
          sdp: localDescription?.sdp ? summarizeSdp(localDescription.sdp) : undefined,
          transceivers: this.summarizeTransceivers()
        });
        this.sendLocalSetup(localDescription);
        this.sendCallSignalingData({
          '@type': 'NegotiateChannels',
          'exchangeId': pendingRemoteNegotiation.exchangeId,
          contents
        });
        if(this.shouldSendLocalOfferAfterRemoteAnswer()) {
          this.log('send local media offer after remote answer', {
            exchangeId: pendingRemoteNegotiation.exchangeId,
            transceivers: this.summarizeTransceivers()
          });
          this.sendLocalMediaOffer();
        }
      }
      this.p2p.handledRemoteExchangeIds.add(pendingRemoteNegotiation.exchangeId);
    } finally {
      if(this.p2p) {
        if(this.p2p.pendingRemoteNegotiation?.exchangeId === pendingRemoteNegotiation.exchangeId) {
          this.p2p.pendingRemoteNegotiation = undefined;
          this.p2p.pendingRemoteContentMids = undefined;
        }
        this.p2p.isApplyingRemoteNegotiation = false;
        if(!this.p2p.pendingLocalExchangeId && !this.p2p.pendingRemoteNegotiation && this.p2p.queuedRemoteNegotiation) {
          this.p2p.pendingRemoteNegotiation = this.p2p.queuedRemoteNegotiation;
          this.p2p.queuedRemoteNegotiation = undefined;
        }
        if(this.p2p.pendingRemoteNegotiation) {
          void this.applyRemoteNegotiation();
        }
      }
    }
  },

  sendLocalSetup(description) {
    if(!this.p2p || !description?.sdp) {
      return;
    }
    const setup = parseInitialSetup(description.sdp);
    const setupKey = JSON.stringify(setup);
    if(this.p2p.lastLocalSetupKey === setupKey) {
      return;
    }
    this.p2p.lastLocalSetupKey = setupKey;
    this.log('send initial setup', {
      setup: {
        ufrag: setup.ufrag,
        fingerprintCount: setup.fingerprints.length,
        renomination: setup.renomination
      }
    });
    this.sendCallSignalingData(setup);
  },

  getActiveLocalMedia() {
    return {
      hasVideo: Boolean(getStreamTrack(this.p2p?.streams.ownVideo)?.enabled),
      hasPresentation: Boolean(getStreamTrack(this.p2p?.streams.ownPresentation)?.enabled)
    };
  },

  prepareTransceiversForRemoteOffer(contents) {
    if(!this.p2p) {
      return;
    }
    const hasRemoteAudio = contents.some((content) => content.type === 'audio');
    const hasRemoteVideo = contents.filter((content) => content.type === 'video').length;
    const shouldUseSharedAudioSection = hasRemoteAudio && !this.p2p.transceivers.audio.mid;
    if(shouldUseSharedAudioSection) {
      this.p2p.transceivers.audio.direction = 'sendrecv';
    } else if(hasRemoteAudio && !this.setRemoteTransceiverDirection('remoteAudio', 'audio', 'recvonly')) {
      this.p2p.transceivers.remoteAudio = this.p2p.connection.addTransceiver('audio', {direction: 'recvonly'});
    }
    if(hasRemoteVideo >= 1 && !this.setRemoteTransceiverDirection('remoteVideo', 'video', 'recvonly')) {
      this.p2p.transceivers.remoteVideo = this.p2p.connection.addTransceiver('video', {direction: 'recvonly'});
    }
    if(hasRemoteVideo >= 2 && !this.setRemoteTransceiverDirection('remotePresentation', 'video', 'recvonly')) {
      this.p2p.transceivers.remotePresentation = this.p2p.connection.addTransceiver('video', {direction: 'recvonly'});
    }
    if(!hasRemoteAudio || shouldUseSharedAudioSection) {
      this.setRemoteTransceiverDirection('remoteAudio', 'audio', 'inactive');
    }
    if(hasRemoteVideo < 1) {
      this.setRemoteTransceiverDirection('remoteVideo', 'video', 'inactive');
    }
    if(hasRemoteVideo < 2) {
      this.setRemoteTransceiverDirection('remotePresentation', 'video', 'inactive');
    }
  },

  setRemoteTransceiverDirection(name, kind, direction) {
    if(!this.p2p?.transceivers[name]) {
      return false;
    }
    try {
      const transceiver = this.p2p.transceivers[name];
      if(transceiver.receiver.track.kind !== kind) {
        return false;
      }
      transceiver.direction = direction;
      return true;
    } catch(err) {
      return false;
    }
  },

  buildRemoteContentMids(contents) {
    if(!this.p2p) {
      return {};
    }
    const [audioContent, mainVideoContent, presentationContent] = orderMediaContents(contents);
    const result = {};
    if(audioContent) {
      result[audioContent.ssrc] = this.p2p.transceivers.audio.mid ?
        (this.p2p.transceivers.remoteAudio?.mid || audioContent.ssrc) : this.getMediaMids().audio;
    }
    if(mainVideoContent) {
      result[mainVideoContent.ssrc] = this.p2p.transceivers.remoteVideo?.mid || mainVideoContent.ssrc;
    }
    if(presentationContent) {
      result[presentationContent.ssrc] = this.p2p.transceivers.remotePresentation?.mid || presentationContent.ssrc;
    }
    return result;
  },

  updateRemoteMediaStateFromOffer(contents) {
    if(!this.p2p) {
      return;
    }
    const remoteVideoCount = contents.filter((content) => content.type === 'video').length;
    this.p2p.remoteMediaState.videoState = remoteVideoCount >= 1 ? 'active' : 'inactive';
    this.p2p.remoteMediaState.screencastState = remoteVideoCount >= 2 ? 'active' : 'inactive';
    this.updateStreams();
  },

  shouldSendLocalOfferAfterRemoteAnswer() {
    if(!this.p2p || this.isOutgoing || this.p2p.pendingLocalExchangeId) {
      return false;
    }
    return Boolean(getStreamTrack(this.p2p.streams.ownAudio)?.enabled ||
      getStreamTrack(this.p2p.streams.ownVideo)?.enabled ||
      getStreamTrack(this.p2p.streams.ownPresentation)?.enabled);
  },

  async bindLocalAudioToSharedRemoteOffer() {
    if(!this.p2p || this.p2p.transceivers.audio.mid) {
      return;
    }
    const audioTrack = this.p2p.senders.audio.track;
    if(!audioTrack?.enabled) {
      return;
    }
    const audioMid = this.getMediaMids().audio;
    const transceiver = this.p2p.connection.getTransceivers().find((item) => {
      return item.mid === audioMid && item.receiver.track.kind === 'audio';
    });
    if(!transceiver || transceiver === this.p2p.transceivers.audio) {
      return;
    }
    await transceiver.sender.replaceTrack(audioTrack);
    transceiver.direction = 'sendrecv';
    this.p2p.transceivers.audio = transceiver;
    this.p2p.senders.audio = transceiver.sender;
    this.p2p.transceivers.remoteAudio = undefined;
    this.log('bound local audio to shared remote offer transceiver', {
      mid: transceiver.mid,
      track: summarizeTrack(audioTrack),
      transceivers: this.summarizeTransceivers()
    });
  },

  buildRemoteSdp(setup, contents, isAnswer) {
    const mids = this.getMediaMids();
    const orderedContents = orderMediaContents(contents);
    const [audioContent, mainVideoContent, presentationContent] = orderedContents;
    const videoPayloadSource = mainVideoContent || presentationContent;
    const localMediaParameters = this.getLocalMediaParameters(mids);
    const remoteContentMids = this.p2p?.pendingRemoteContentMids || {};
    const shouldUseSharedAudioSection = !isAnswer && Boolean(audioContent) && !this.p2p?.transceivers.audio.mid;
    const remoteAudioMid = shouldUseSharedAudioSection || isAnswer ?
      mids.audio : (audioContent ? remoteContentMids[audioContent.ssrc] : mids.audio);
    const remoteVideoMid = isAnswer ?
      mids.video : (mainVideoContent ? remoteContentMids[mainVideoContent.ssrc] : mids.video);
    const remotePresentationMid = isAnswer ?
      mids.presentation : (presentationContent ? remoteContentMids[presentationContent.ssrc] : mids.presentation);
    const localOfferSdp = this.p2p?.connection.localDescription?.type === 'offer' ?
      this.p2p.connection.localDescription.sdp : undefined;
    const sharedAudioDirection = shouldUseSharedAudioSection ? 'sendrecv' : undefined;
    const entries = isAnswer ?
      this.buildAnswerSsrcs(contents, mids) :
      [
        Object.assign({}, buildSsrc(audioContent, remoteAudioMid, false), {direction: sharedAudioDirection}),
        buildSsrc(mainVideoContent, remoteVideoMid, true),
        buildSsrc(presentationContent, remotePresentationMid, true, true)
      ];
    if(!isAnswer && this.shouldAddLocalAudioOfferSection(entries, mids)) {
      entries.push(Object.assign({}, buildSsrc(undefined, mids.audio, false), {isLocalOnly: true, isRemoved: false}));
    }
    return SDPBuilder.fromP2p({
      setup,
      mids,
      isAnswer,
      entries,
      audioPayloadTypes: audioContent?.payloadTypes?.map(payloadTypeToConference) ||
        localMediaParameters.audioPayloadTypes,
      audioExtensions: audioContent?.rtpExtensions || localMediaParameters.audioExtensions,
      videoPayloadTypes: filterRemoteVideoPayloadTypes(videoPayloadSource)?.map(payloadTypeToConference) ||
        localMediaParameters.videoPayloadTypes,
      videoExtensions: videoPayloadSource?.rtpExtensions || localMediaParameters.videoExtensions,
      sectionOrder: isAnswer ? this.getLocalOfferSections() : this.getEstablishedSections(),
      bundleMids: isAnswer && localOfferSdp ? parseBundleMids(localOfferSdp) : undefined,
      shouldKeepRemoteReceiveSection: (section) => this.shouldKeepRemoteReceiveSection(section)
    });
  },

  getLocalOfferSections() {
    if(!this.p2p?.connection.localDescription?.sdp || this.p2p.connection.localDescription.type !== 'offer') {
      return undefined;
    }
    return parseSdpSections(this.p2p.connection.localDescription.sdp).filter((section) => section.kind !== 'session');
  },

  getEstablishedSections() {
    const sdp = this.p2p?.connection.remoteDescription?.sdp || this.p2p?.connection.localDescription?.sdp;
    if(!sdp) {
      return undefined;
    }
    return parseSdpSections(sdp).filter((section) => section.kind !== 'session');
  },

  getLocalMediaParameters(mids) {
    const sections = this.p2p?.connection.localDescription?.sdp ?
      parseSdpSections(this.p2p.connection.localDescription.sdp) : [];
    const audioSection = sections.find((section) => section.mid === mids.audio);
    const videoSection = sections.find((section) => section.mid === mids.video) ||
      sections.find((section) => section.mid === mids.presentation);
    return {
      audioPayloadTypes: audioSection?.kind === 'audio' ?
        parsePayloadTypes(audioSection).map(payloadTypeToConference) : getDefaultAudioPayloadTypes(),
      audioExtensions: audioSection?.kind === 'audio' ? parseExtmaps(audioSection) : [],
      videoPayloadTypes: videoSection?.kind === 'video' ?
        parsePayloadTypes(videoSection).map(payloadTypeToConference) : getDefaultVideoPayloadTypes(),
      videoExtensions: videoSection?.kind === 'video' ? parseExtmaps(videoSection) : []
    };
  },

  shouldAddLocalAudioOfferSection(entries, mids) {
    const audioTrack = this.p2p?.transceivers.audio.sender.track;
    const sections = this.getEstablishedSections() || [];
    return Boolean(audioTrack?.enabled) &&
      !entries.some((entry) => entry.mid === mids.audio && !entry.isRemoved) &&
      !sections.some((section) => section.mid === mids.audio);
  },

  buildAnswerSsrcs(contents, mids) {
    let videoIndex = 0;
    return contents.map((content) => {
      const mid = this.p2p?.pendingLocalContentMids?.[content.ssrc] ||
        (content.type === 'audio' ? mids.audio : (videoIndex++ ? mids.presentation : mids.video));
      return buildSsrc(content, mid, content.type === 'video', mid === mids.presentation);
    });
  },

  parseAnswerContents(sdp, offeredContents, mids) {
    const sections = parseSdpSections(sdp);
    const audioSection = sections.find((section) => section.mid === mids.audio);
    const videoSections = [
      sections.find((section) => section.mid === mids.video),
      sections.find((section) => section.mid === mids.presentation)
    ].filter(Boolean);
    let videoIndex = 0;
    return offeredContents.map((content) => {
      const remoteMid = this.p2p?.pendingRemoteContentMids?.[content.ssrc];
      const section = remoteMid ? sections.find((item) => item.mid === remoteMid) :
        (content.type === 'audio' ? audioSection : videoSections[videoIndex++]);
      if(!section || getSdpPort(section) === 0) {
        return undefined;
      }
      const direction = getSdpDirection(section);
      if(direction !== 'recvonly' && direction !== 'sendrecv') {
        return undefined;
      }
      const acceptedContent = parseMediaContent(section, content.type, content);
      if(!acceptedContent.payloadTypes?.length) {
        return undefined;
      }
      return acceptedContent;
    }).filter(Boolean);
  },

  shouldKeepRemoteReceiveSection(section) {
    if(!this.p2p || getSdpDirection(section) !== 'recvonly') {
      return false;
    }
    const mid = section.mid;
    if(section.kind === 'audio') {
      return mid === this.p2p.transceivers.remoteAudio?.mid && hasLiveTrack(this.p2p.streams.audio);
    }
    if(section.kind === 'video') {
      return (mid === this.p2p.transceivers.remoteVideo?.mid && hasLiveTrack(this.p2p.streams.video)) ||
        (mid === this.p2p.transceivers.remotePresentation?.mid && hasLiveTrack(this.p2p.streams.presentation));
    }
    return false;
  },

  summarizeTransceivers() {
    if(!this.p2p) {
      return [];
    }
    return [
      {name: 'audio', transceiver: this.p2p.transceivers.audio},
      {name: 'remoteAudio', transceiver: this.p2p.transceivers.remoteAudio},
      {name: 'video', transceiver: this.p2p.transceivers.video},
      {name: 'remoteVideo', transceiver: this.p2p.transceivers.remoteVideo},
      {name: 'presentation', transceiver: this.p2p.transceivers.presentation},
      {name: 'remotePresentation', transceiver: this.p2p.transceivers.remotePresentation}
    ].map(({name, transceiver}) => {
      if(!transceiver) {
        return {name};
      }
      return {
        name,
        mid: transceiver.mid,
        direction: transceiver.direction,
        currentDirection: transceiver.currentDirection,
        senderTrack: summarizeTrack(transceiver.sender.track || undefined),
        receiverTrack: summarizeTrack(transceiver.receiver.track || undefined)
      };
    });
  }
};
