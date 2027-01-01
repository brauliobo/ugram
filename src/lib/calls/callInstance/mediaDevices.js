import getStream from '@lib/calls/helpers/getStream';
import shouldMirrorVideoTrack from '@lib/calls/helpers/shouldMirrorVideoTrack';
import {getStreamTrack, getUserStream, stopStream, summarizeTrack} from '@lib/calls/p2P/utils';

async function replaceInputDeviceTrack(call, {kind, deviceId, streamKey, isActive, fallbacks, methodName, onReplaced}) {
  if(!call.p2p || !isActive()) {
    return;
  }
  const sender = call.p2p.senders[kind];
  if(!sender) {
    return;
  }
  let newStream;
  try {
    newStream = await getStream({
      [kind]: deviceId ? {deviceId: {exact: deviceId}} : true
    });
  } catch(err) {
    call.log?.warn?.(`${methodName} getUserMedia failed`, err);
    return;
  }
  if(!call.p2p || call.isClosing) {
    newStream.getTracks().forEach((t) => t.stop());
    return;
  }
  const getTracks = kind === 'video' ? 'getVideoTracks' : 'getAudioTracks';
  const newTrack = newStream[getTracks]()[0];
  const oldStream = call.p2p.streams[streamKey];
  const oldTrack = oldStream?.[getTracks]()[0];
  if(!newTrack || !oldTrack) {
    newStream.getTracks().forEach((t) => t.stop());
    return;
  }
  try {
    await sender.replaceTrack(newTrack);
  } catch(err) {
    call.log?.warn?.(`${methodName} replaceTrack failed`, err);
    newStream.getTracks().forEach((t) => t.stop());
    return;
  }
  if(!call.p2p || call.isClosing) {
    newStream.getTracks().forEach((t) => t.stop());
    return;
  }
  if(oldStream && !fallbacks.includes(oldStream)) {
    oldStream.getTracks().forEach((t) => t.stop());
  }
  call.p2p.streams[streamKey] = newStream;
  onReplaced?.(newStream);
  call.updateStreams();
  call.sendLocalMediaState();
}

export const mediaDeviceMethods = {
  replaceSenderTrack(kind, oldTrack, newTrack) {
    const connection = this.p2p?.connection;
    if(!connection) {
      return;
    }
    for(const sender of connection.getSenders()) {
      if(sender.track === oldTrack || (sender.track?.kind === kind && !sender.track)) {
        sender.replaceTrack(newTrack).catch((err) => this.log?.warn?.('replaceSenderTrack', err));
      }
    }
  },

  async setInputVideoDeviceId(deviceId) {
    return replaceInputDeviceTrack(this, {
      kind: 'video',
      deviceId,
      streamKey: 'ownVideo',
      isActive: () => this.isSharingVideo,
      fallbacks: [this.p2p?.blackVideo, this.p2p?.blackPresentation],
      methodName: 'setInputVideoDeviceId',
      onReplaced: (newStream) => {
        const inputEl = this.videoElements.get('input');
        if(inputEl) {
          inputEl.srcObject = newStream;
        }
      }
    });
  },

  async setInputAudioDeviceId(deviceId) {
    return replaceInputDeviceTrack(this, {
      kind: 'audio',
      deviceId,
      streamKey: 'ownAudio',
      isActive: () => !this.isMuted,
      fallbacks: [this.p2p?.silence],
      methodName: 'setInputAudioDeviceId'
    });
  },

  getVideoElement(type) {
    const streams = this.getStreams();
    if(!streams) {
      return undefined;
    }
    const stream = type === 'input' ?
      (this.isSharingScreen ? streams.ownPresentation : streams.ownVideo) :
      (streams.presentation || streams.video);
    if(!stream) {
      return undefined;
    }
    let element = this.videoElements.get(type);
    if(!element) {
      element = document.createElement('video');
      element.autoplay = true;
      element.muted = true;
      element.setAttribute('playsinline', 'true');
      const track = stream.getVideoTracks()[0];
      if(type === 'input' && shouldMirrorVideoTrack(track)) {
        element.classList.add('call-video-mirror');
      }
      this.videoElements.set(type, element);
    }
    if(element.srcObject !== stream) {
      element.srcObject = stream;
    }
    return element;
  },

  toggleScreenSharing() {
    return this.toggleStream('presentation').then(() => {
      this.dispatchEvent('mediaState', this.getMediaState('input'));
    });
  },

  toggleVideoSharing() {
    return this.toggleStream('video').then(() => {
      this.dispatchEvent('mediaState', this.getMediaState('input'));
    });
  },

  getOwnTrackEnabled(streamType) {
    const streams = this.getStreams();
    const stream = streamType === 'audio' ? streams?.ownAudio :
      (streamType === 'video' ? streams?.ownVideo : streams?.ownPresentation);
    return !!stream?.getTracks()[0]?.enabled;
  },

  getMediaState(direction) {
    if(direction === 'output') {
      return this.outputMediaState;
    }
    return {
      kind: 'mediaState',
      direction,
      muted: this.isMuted,
      batteryLow: false,
      screen: this.isSharingScreen ? 'active' : 'inactive',
      rotation: 0,
      video: this.isSharingVideo ? 'active' : 'inactive'
    };
  },

  setMediaState(mediaState) {
    this.outputMediaState = mediaState;
    this.dispatchEvent('mediaState', mediaState);
  },

  getStreams() {
    return this.p2p?.streams;
  },

  updateStreams() {
    if(!this.p2p) {
      return;
    }
    const remote = this.p2p.remoteMediaState;
    this.setMediaState({
      kind: 'mediaState',
      direction: 'output',
      muted: Boolean(remote.muted),
      batteryLow: Boolean(remote.batteryLow),
      screen: remote.screen === 'active' ? 'active' : 'inactive',
      rotation: remote.rotation || 0,
      video: remote.video === 'active' ? 'active' : 'inactive'
    });
  },

  getSender(streamType) {
    if(!this.p2p) return undefined;
    if(streamType === 'audio') return this.p2p.senders.audio;
    if(streamType === 'video') return this.p2p.senders.video;
    return this.p2p.senders.presentation;
  },

  getTransceiver(streamType) {
    if(!this.p2p) return undefined;
    if(streamType === 'audio') return this.p2p.transceivers.audio;
    if(streamType === 'video') return this.p2p.transceivers.video;
    return this.p2p.transceivers.presentation;
  },

  setLocalVideoTransceiver(streamType, transceiver) {
    if(!this.p2p) return;
    if(streamType === 'video') {
      this.p2p.transceivers.video = transceiver;
      this.p2p.senders.video = transceiver.sender;
    } else {
      this.p2p.transceivers.presentation = transceiver;
      this.p2p.senders.presentation = transceiver.sender;
    }
  },

  setOwnStream(streamType, stream) {
    if(!this.p2p) return;
    if(streamType === 'audio') {
      this.p2p.streams.ownAudio = stream;
    } else if(streamType === 'video') {
      this.p2p.streams.ownVideo = stream;
    } else {
      this.p2p.streams.ownPresentation = stream;
    }
  },

  getOwnStream(streamType) {
    if(!this.p2p) return undefined;
    if(streamType === 'audio') return this.p2p.streams.ownAudio;
    if(streamType === 'video') return this.p2p.streams.ownVideo;
    return this.p2p.streams.ownPresentation;
  },

  getFallbackStream(streamType) {
    if(!this.p2p) return undefined;
    if(streamType === 'audio') return this.p2p.silence;
    if(streamType === 'video') return this.p2p.blackVideo;
    return this.p2p.blackPresentation;
  },

  async switchCameraInput() {
    if(!this.p2p || !this.p2p.facingMode) {
      return;
    }
    const sender = this.getSender('video');
    if(!sender) {
      this.log('switch camera skipped: missing sender');
      return;
    }
    const nextFacingMode = this.p2p.facingMode === 'environment' ? 'user' : 'environment';
    let newStream;
    try {
      newStream = await getUserStream('video', nextFacingMode);
      const newTrack = getStreamTrack(newStream);
      if(!newTrack) {
        stopStream(newStream);
        return;
      }
      const oldStream = this.p2p.streams.ownVideo;
      await sender.replaceTrack(newTrack);
      this.p2p.facingMode = nextFacingMode;
      this.p2p.streams.ownVideo = newStream;
      stopStream(oldStream, this.p2p.blackVideo);
      this.updateStreams();
      this.sendLocalMediaState();
    } catch(err) {
      stopStream(newStream);
      this.log('switch camera failed');
    }
  },

  async toggleStream(streamType, value = undefined) {
    if(!this.p2p) {
      return;
    }
    const stream = this.getOwnStream(streamType);
    const track = getStreamTrack(stream);
    const sender = this.getSender(streamType);
    if(!track || (streamType === 'audio' && !sender)) {
      this.log('toggle skipped: missing track or sender', {
        streamType,
        track: summarizeTrack(track),
        hasSender: Boolean(sender)
      });
      return;
    }
    const shouldEnable = value === undefined ? !track.enabled : value;
    try {
      let hasChanged = false;
      let shouldRenegotiate = false;
      if(shouldEnable && !track.enabled) {
        const facingMode = streamType === 'video' ? this.p2p.facingMode || 'user' : undefined;
        let newStream;
        try {
          newStream = await getUserStream(streamType, facingMode);
        } catch(err) {
          if(streamType === 'presentation' && err?.name === 'NotAllowedError') {
            return;
          }
          throw err;
        }
        const newTrack = getStreamTrack(newStream);
        if(!newTrack) {
          stopStream(newStream);
          return;
        }
        try {
          newTrack.onended = () => {
            void this.toggleStream(streamType, false);
          };
          let transceiver = this.getTransceiver(streamType);
          const shouldCreateVideoTransceiver = streamType !== 'audio' &&
            (!sender || !transceiver || transceiver.currentDirection === 'stopped');
          if(shouldCreateVideoTransceiver) {
            transceiver = this.p2p.connection.addTransceiver(newTrack, {
              direction: 'sendrecv',
              streams: [newStream]
            });
            this.setLocalVideoTransceiver(streamType, transceiver);
            shouldRenegotiate = true;
          } else {
            await sender.replaceTrack(newTrack);
          }
          if(transceiver && streamType !== 'audio') {
            shouldRenegotiate ||= !transceiver.mid || transceiver.currentDirection === 'inactive';
            transceiver.direction = 'sendrecv';
          }
          this.setOwnStream(streamType, newStream);
        } catch(err) {
          stopStream(newStream);
          throw err;
        }
        hasChanged = true;
        if(streamType === 'video' || streamType === 'presentation') {
          if(streamType === 'video') {
            this.p2p.facingMode = facingMode;
          }
          this.p2p.isUpdatingExclusiveVideo = true;
          await this.toggleStream(streamType === 'video' ? 'presentation' : 'video', false);
          this.p2p.isUpdatingExclusiveVideo = false;
        }
      } else if(!shouldEnable && track.enabled) {
        const fallback = this.getFallbackStream(streamType);
        const fallbackTrack = getStreamTrack(fallback);
        if(!fallback || !fallbackTrack || !sender) {
          return;
        }
        try {
          await sender.replaceTrack(fallbackTrack);
        } catch(err) {
          this.log('toggle failed replacing stream with fallback', {
            error: err instanceof Error ? err.message : String(err),
            streamType
          });
          return;
        }
        stopStream(stream, fallback);
        this.setOwnStream(streamType, fallback);
        hasChanged = true;
      }
      if(!hasChanged) {
        return;
      }
      this.updateStreams();
      this.sendLocalMediaState();
      shouldRenegotiate = shouldRenegotiate &&
        !this.p2p.isStarting &&
        !this.p2p.isUpdatingExclusiveVideo &&
        (streamType === 'video' || streamType === 'presentation');
      if(shouldRenegotiate) {
        void this.sendOffer();
      }
    } catch(err) {
      this.log('toggle failed', {
        streamType,
        shouldEnable,
        error: err instanceof Error ? {
          name: err.name,
          message: err.message
        } : String(err)
      });
      throw err;
    }
  }
};
