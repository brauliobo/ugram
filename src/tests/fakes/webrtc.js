/**
 * `RTCPeerConnection` for a realm without a network. It offers and answers real SDP,
 * reports the remote tracks the remote description announces, and connects once both
 * descriptions and a remote candidate are there. The test is the far end of the media path:
 * it reads what a data channel sent and delivers messages to it.
 */
import {Log} from './log';
import {MediaStream, MediaStreamTrack} from './media';

export const peerConnections = [];

let nextSsrc = 1000;
export function setNextSsrc(value) {
  nextSsrc = value >>> 0;
}
const FINGERPRINT = Array.from({length: 32}, (_, i) => i.toString(16).padStart(2, '0').toUpperCase()).join(':');
const CODECS = {
  audio: {payload: 111, lines: ['a=rtpmap:111 opus/48000/2', 'a=fmtp:111 minptime=10;useinbandfec=1']},
  video: {payload: 96, lines: ['a=rtpmap:96 VP8/90000']}
};
const CODEC_LINE = /^a=(rtpmap|fmtp|rtcp-fb|extmap):/;

const later = (run) => queueMicrotask(run);

/**
 * An operation of a connection, as WebRTC chains them: it takes effect in a later task. Closing
 * the connection meanwhile leaves its promise pending for good; a closed connection rejects it.
 */
function operation(connection, run) {
  if(connection.signalingState === 'closed') {
    return Promise.reject(new DOMException('The RTCPeerConnection is closed', 'InvalidStateError'));
  }

  return new Promise((resolve) => setImmediate(() => connection.signalingState === 'closed' || resolve(run())));
}

function parseSections(sdp) {
  return sdp.split(/\r?\nm=/).slice(1).map((text) => {
    const lines = text.split(/\r?\n/).filter(Boolean);
    const value = (prefix) => lines.find((line) => line.startsWith(prefix))?.slice(prefix.length);
    const [kind, port] = lines[0].split(' ');
    return {
      kind,
      port: +port,
      mid: value('a=mid:'),
      direction: ['sendrecv', 'sendonly', 'recvonly', 'inactive'].find((direction) => lines.includes(`a=${direction}`)) ?? 'sendrecv',
      msid: value('a=msid:')?.split(' ')[0],
      ssrc: value('a=ssrc:')?.split(' ')[0],
      codecs: lines.filter((line) => CODEC_LINE.test(line))
    };
  });
}

class Emitter extends EventTarget {
  emit(type, props = {}) {
    const event = Object.assign(new Event(type), props);
    this[`on${type}`]?.(event);
    this.dispatchEvent(event);
  }
}

export class RTCDataChannel extends Emitter {
  readyState = 'connecting';
  /** What this side sent, in order. */
  sent = new Log();

  constructor(label, {id} = {}) {
    super();
    Object.assign(this, {label, id});
  }

  send(data) {
    this.sent.push(data);
  }

  open() {
    if(this.readyState === 'connecting') {
      this.readyState = 'open';
      this.emit('open');
    }
  }

  receive(data) {
    this.emit('message', {data});
  }

  close() {
    this.readyState = 'closed';
  }
}

export class RTCPeerConnection extends Emitter {
  signalingState = 'stable';
  connectionState = 'new';
  iceConnectionState = 'new';
  iceGatheringState = 'new';
  localDescription = null;
  remoteDescription = null;
  transceivers = [];
  channels = [];
  candidates = [];
  ufrag = `ufrag${nextSsrc}`;
  nextMid = 0;
  dataMid = undefined;

  constructor(configuration) {
    super();
    this.configuration = configuration;
    peerConnections.push(this);
  }

  addTransceiver(source, {direction = 'sendrecv', streams = []} = {}, internal = false) {
    const track = typeof(source) === 'string' ? null : source;
    const kind = track?.kind ?? source;
    const connection = this;
    const sender = {
      track,
      streams,
      ssrc: nextSsrc += 2,
      replaceTrack(next) {
        return operation(connection, () => void(this.track = next));
      },
      getParameters: () => ({encodings: [{}]}),
      setParameters: () => Promise.resolve()
    };
    const transceiver = {mid: null, direction, currentDirection: null, sender, receiver: {track: new MediaStreamTrack(kind, 'remote')}};
    this.transceivers.push(transceiver);
    if(!internal) {
      this.scheduleNegotiationNeeded();
    }
    return transceiver;
  }

  scheduleNegotiationNeeded() {
    if(this.negotiationNeeded) {
      return;
    }
    this.negotiationNeeded = true;
    later(() => {
      this.negotiationNeeded = false;
      if(this.signalingState === 'stable') {
        this.emit('negotiationneeded');
      }
    });
  }

  getTransceivers() {
    return [...this.transceivers];
  }

  getSenders() {
    return this.transceivers.map((transceiver) => transceiver.sender);
  }

  getReceivers() {
    return this.transceivers.map((transceiver) => transceiver.receiver);
  }

  createDataChannel(label, options) {
    const channel = new RTCDataChannel(label, options);
    this.channels.push(channel);
    return channel;
  }

  section(kind, mid, direction, sender, codecs) {
    const sends = direction === 'sendrecv' || direction === 'sendonly';
    const {payload, lines} = CODECS[kind];
    const payloads = codecs.length ? codecs.filter((line) => line.startsWith('a=rtpmap:')).map((line) => line.slice(9).split(' ')[0]) : [payload];
    const {ssrc} = sender;
    return [
      `m=${kind} 9 UDP/TLS/RTP/SAVPF ${payloads.join(' ')}`,
      'c=IN IP4 0.0.0.0',
      `a=mid:${mid}`,
      ...this.transportLines(),
      `a=${direction}`,
      'a=rtcp-mux',
      ...(codecs.length ? codecs : lines),
      ...(sends && kind === 'video' ? [`a=ssrc-group:FID ${ssrc} ${ssrc + 1}`] : []),
      ...(sends ? [`a=ssrc:${ssrc} cname:fake`] : []),
      ...(sends && kind === 'video' ? [`a=ssrc:${ssrc + 1} cname:fake`] : [])
    ];
  }

  transportLines() {
    return [`a=ice-ufrag:${this.ufrag}`, `a=ice-pwd:${this.ufrag}-password-of-24-chars`, `a=fingerprint:sha-256 ${FINGERPRINT}`, 'a=setup:actpass'];
  }

  describe(type) {
    const offered = type === 'answer' ? parseSections(this.remoteDescription.sdp) : undefined;
    let sections;
    if(offered) {
      sections = offered.map((section) => {
        if(section.kind === 'application') {
          return this.applicationSection(section.mid);
        }
        const transceiver = this.transceivers.find((transceiver) => transceiver.mid === section.mid);
        if(!transceiver) {
          return [`m=${section.kind} 0 UDP/TLS/RTP/SAVPF ${CODECS[section.kind].payload}`, `a=mid:${section.mid}`, 'a=inactive'];
        }
        const offersToSend = section.direction === 'sendrecv' || section.direction === 'sendonly';
        const sends = transceiver.sender.track && (transceiver.direction === 'sendrecv' || transceiver.direction === 'sendonly') &&
          (section.direction === 'sendrecv' || section.direction === 'recvonly');
        const direction = sends ? (offersToSend ? 'sendrecv' : 'sendonly') : (offersToSend ? 'recvonly' : 'inactive');
        return this.section(section.kind, section.mid, direction, transceiver.sender, section.codecs);
      });
    } else {
      sections = this.transceivers.map((transceiver) => {
        transceiver.offeredMid ??= transceiver.mid ?? String(this.nextMid++);
        return this.section(transceiver.receiver.track.kind, transceiver.offeredMid, transceiver.direction, transceiver.sender, []);
      });
      if(this.channels.length) {
        this.dataMid ??= String(this.nextMid++);
        sections.push(this.applicationSection(this.dataMid));
      }
    }
    const mids = sections.map((lines) => lines.find((line) => line.startsWith('a=mid:')).slice(6));
    return ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', `a=group:BUNDLE ${mids.join(' ')}`, ...sections.flat(), ''].join('\r\n');
  }

  applicationSection(mid) {
    return ['m=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', `a=mid:${mid}`, ...this.transportLines(), 'a=sctp-port:5000'];
  }

  createOffer() {
    return operation(this, () => ({type: 'offer', sdp: this.describe('offer')}));
  }

  createAnswer() {
    return operation(this, () => ({type: 'answer', sdp: this.describe('answer')}));
  }

  setLocalDescription(description) {
    return operation(this, () => this.applyLocalDescription(description));
  }

  applyLocalDescription(description) {
    if(description.type === 'rollback') {
      this.localDescription = null;
      this.signalingState = 'stable';
      return;
    }

    this.transceivers.forEach((transceiver) => transceiver.mid ??= transceiver.offeredMid ?? null);
    this.localDescription = {type: description.type, sdp: description.sdp};
    this.signalingState = description.type === 'offer' ? 'have-local-offer' : 'stable';
    later(() => {
      this.gather();
      this.connect();
    });
  }

  setRemoteDescription(description) {
    return operation(this, () => this.applyRemoteDescription(description));
  }

  applyRemoteDescription({type, sdp}) {
    this.remoteDescription = {type, sdp};
    this.signalingState = type === 'offer' ? 'have-remote-offer' : 'stable';
    this.nextMid = Math.max(this.nextMid, ...parseSections(sdp).map((section) => +section.mid + 1 || 0));
    for(const section of parseSections(sdp).filter((section) => section.kind !== 'application' && section.port)) {
      let transceiver = this.transceivers.find((transceiver) => (transceiver.mid ?? transceiver.offeredMid) === section.mid);
      if(!transceiver) {
        transceiver = this.addTransceiver(section.kind, {direction: 'recvonly'}, true);
      }
      transceiver.mid = section.mid;
      const sends = section.direction === 'sendrecv' || section.direction === 'sendonly';
      if(sends && section.ssrc && transceiver.remoteSsrc !== section.ssrc) {
        transceiver.remoteSsrc = section.ssrc;
        const {track} = transceiver.receiver;
        const stream = new MediaStream([track]);
        if(section.msid) {
          stream.id = section.msid;
        }
        this.emit('track', {track, transceiver, receiver: transceiver.receiver, streams: [stream]});
      }
    }
    later(() => this.connect());
  }

  gather() {
    if(this.iceGatheringState !== 'new' || this.signalingState === 'closed') {
      return;
    }
    this.iceGatheringState = 'complete';
    const candidate = {
      candidate: 'candidate:1 1 udp 2122260223 192.0.2.1 54321 typ host',
      sdpMid: '0',
      sdpMLineIndex: 0,
      usernameFragment: this.ufrag
    };
    this.emit('icecandidate', {candidate: {...candidate, toJSON: () => candidate}});
  }

  addIceCandidate(candidate) {
    return operation(this, () => {
      this.candidates.push(candidate);
      later(() => this.connect());
    });
  }

  connect() {
    const hasCandidates = this.candidates.length || /\ba=candidate:/m.test(this.remoteDescription?.sdp || '');
    if(this.signalingState === 'closed' || !this.localDescription || !this.remoteDescription || !hasCandidates) {
      return;
    }
    if(this.connectionState !== 'connected') {
      this.connectionState = this.iceConnectionState = 'connected';
      this.emit('iceconnectionstatechange');
      this.emit('connectionstatechange');
    }
    this.channels.forEach((channel) => channel.open());
    if(!this.channels.length && parseSections(this.remoteDescription.sdp).some((section) => section.kind === 'application')) {
      const channel = this.createDataChannel('data');
      this.emit('datachannel', {channel});
      channel.open();
    }
  }

  restartIce() {}

  getStats() {
    return Promise.resolve(new Map());
  }

  close() {
    this.signalingState = this.connectionState = this.iceConnectionState = 'closed';
    this.channels.forEach((channel) => channel.close());
  }
}

class RTCRtpReceiver {
  static getCapabilities(kind) {
    return {codecs: [{mimeType: kind === 'video' ? 'video/VP8' : 'audio/opus', clockRate: kind === 'video' ? 90000 : 48000}], headerExtensions: []};
  }
}

export function installWebRTC() {
  Object.assign(globalThis, {RTCPeerConnection, RTCRtpReceiver, RTCRtpSender: RTCRtpReceiver});
  Object.assign(window, {RTCPeerConnection, RTCRtpReceiver, RTCRtpSender: RTCRtpReceiver});
}
