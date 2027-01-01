/**
 * The other person's Telegram client in a private call: its own key exchange, signaling
 * encryption and negotiation, written from the protocol and not from the app's code.
 */
import {createCipheriv, createHash, randomBytes} from 'node:crypto';
import {gunzipSync, gzipSync} from 'node:zlib';
import {Log} from '../../fakes/log';
import {DH_PRIME, FINGERPRINT_EMOJI} from './callConstants';
import {callsOf} from './calls';
import {Sctp} from './sctp';

const PROTOCOL = {
  _: 'phoneCallProtocol',
  pFlags: {udp_p2p: true, udp_reflector: true},
  min_layer: 65,
  max_layer: 92,
  library_versions: ['13.0.0']
};
const AUDIO = {
  type: 'audio',
  ssrc: '1000',
  ssrcGroups: [],
  payloadTypes: [{id: 111, name: 'opus', clockrate: 48000, channels: 2}],
  rtpExtensions: []
};
const VIDEO = {
  type: 'video',
  ssrc: '2000',
  ssrcGroups: [{semantics: 'FID', ssrcs: [2000, 2001]}],
  payloadTypes: [
    {id: 100, name: 'VP8', clockrate: 90000, channels: 0},
    {id: 101, name: 'rtx', clockrate: 90000, channels: 0, parameters: {apt: '100'}}
  ],
  rtpExtensions: []
};

const hash = (algorithm, ...parts) => createHash(algorithm).update(Buffer.concat(parts)).digest();

function power(base, exponent) {
  let result = 1n;
  for(; exponent; exponent >>= 1n, base = base * base % DH_PRIME) {
    if(exponent & 1n) result = result * base % DH_PRIME;
  }
  return Buffer.from(result.toString(16).padStart(512, '0'), 'hex');
}

const number = (bytes) => BigInt(`0x${Buffer.from(bytes).toString('hex')}`);

export class CallPeer {
  updates = new Log();
  signals = new Log();
  secret = number(randomBytes(256));
  offers = new Set();
  heldAnswers = [];
  deferAnswers = false;
  exchangeId = 0;
  sequence = 0;
  media = {'@type': 'MediaState', muted: false, lowBattery: false, videoState: 'inactive', screencastState: 'inactive', videoRotation: 0};

  constructor(server, user) {
    this.calls = callsOf(server);
    this.user = user;
    this.calls.peers.set(user.id, this);
  }

  get publicValue() {
    return power(3n, this.secret);
  }

  /** Calls `participant`. */
  ring(participant, {video = false, verificationError} = {}) {
    this.verificationError = verificationError;
    this.caller = true;
    const g_a_hash = new Uint8Array(hash('sha256', this.publicValue));
    if(verificationError === 'commitment') g_a_hash[0] ^= 1;
    this.call = this.calls.request(this.user.id, participant.id, {g_a_hash, protocol: PROTOCOL, pFlags: {video}});
  }

  answer() {
    this.calls.accept(this.call, new Uint8Array(this.publicValue));
  }

  hangUp({reason = 'phoneCallDiscardReasonHangup', duration = 0} = {}) {
    this.calls.discard(this.call, this.user.id, {reason: {_: reason}, duration});
  }

  /** Refusing a ringing call and being in another call look the same to the caller. */
  decline() {
    this.hangUp({reason: 'phoneCallDiscardReasonBusy'});
  }

  /** The state of the current call with this constructor, past or future. */
  state(constructor) {
    return this.updates.next((call) => call._ === constructor && call.id === this.call?.id);
  }

  /** The app calls this side; `ring` is the other direction. */
  incoming() {
    return this.updates.next((call) => call._ === 'phoneCallRequested');
  }

  receive(update) {
    if(update._ === 'updatePhoneCallSignalingData') {
      return this.receiveSignal(update.data);
    }

    const state = update.phone_call;
    if(state._ === 'phoneCallRequested') {
      this.call = this.calls.list.get(state.id);
      this.calls.received(this.call);
    } else if(state._ === 'phoneCallAccepted') {
      this.agree(state.g_b);
      const fingerprint = this.verificationError === 'fingerprint' ? String(BigInt(this.fingerprint) ^ 1n) : this.fingerprint;
      this.calls.confirm(this.call, new Uint8Array(this.publicValue), fingerprint);
      if(this.verificationError) return;
      this.setup();
      this.offer([AUDIO]);
    } else if(state._ === 'phoneCall') {
      this.agree(state.g_a_or_b);
      if(!hash('sha256', this.gA).equals(Buffer.from(this.call.g_a_hash)) || state.key_fingerprint !== this.fingerprint) {
        throw new Error('The app confirmed the call with a key that does not match its commitment');
      }
    }
    this.updates.push(state);
  }

  agree(otherValue) {
    this.key = power(number(otherValue), this.secret);
    this.gA = this.caller ? this.publicValue : Buffer.from(otherValue);
    this.fingerprint = hash('sha1', this.key).readBigInt64LE(12).toString();
    this.sctp = new Sctp((packet) => this.calls.signal(this.call, this.user.id, packet));
  }

  /** The four emoji this side shows for the key. */
  emojis() {
    const digest = hash('sha256', this.key, this.gA);
    return [0, 8, 16, 24].map((offset) => {
      const index = (digest.readBigUInt64BE(offset) & 0x7FFFFFFFFFFFFFFFn) % BigInt(FINGERPRINT_EMOJI.length);
      return FINGERPRINT_EMOJI[Number(index)];
    });
  }

  /** MTProto 2.0 encryption as `tgcalls` uses it; `outgoing` is the sender of the packet. */
  cipher(outgoing, msgKey, data) {
    const x = (outgoing ? 0 : 8) + 128;
    const a = hash('sha256', msgKey, this.key.subarray(x, x + 36));
    const b = hash('sha256', this.key.subarray(40 + x, 76 + x), msgKey);
    const key = Buffer.concat([a.subarray(0, 8), b.subarray(8, 24), a.subarray(24, 32)]);
    const iv = Buffer.concat([b.subarray(0, 4), a.subarray(8, 16), b.subarray(24, 28)]);
    return createCipheriv('aes-256-ctr', key, iv).update(data);
  }

  msgKey(outgoing, data) {
    const x = (outgoing ? 0 : 8) + 128;
    return hash('sha256', this.key.subarray(88 + x, 120 + x), data).subarray(8, 24);
  }

  send(message) {
    const header = Buffer.alloc(4);
    header.writeUInt32BE(++this.sequence);
    const data = Buffer.concat([header, gzipSync(JSON.stringify(message))]);
    const msgKey = this.msgKey(this.caller, data);
    this.sctp.send(Buffer.concat([msgKey, this.cipher(this.caller, msgKey, data)]));
  }

  receiveSignal(packet) {
    for(const payload of this.sctp.receive(packet)) {
      const msgKey = payload.subarray(0, 16);
      const data = this.cipher(!this.caller, msgKey, payload.subarray(16));
      if(!this.msgKey(!this.caller, data).equals(msgKey)) {
        throw new Error('The app sent signaling data the other side cannot decrypt');
      }

      const message = JSON.parse(gunzipSync(data.subarray(4)));
      this.signals.push(message);
      this.negotiate(message);
    }
  }

  setup() {
    this.sentSetup = true;
    const fingerprint = randomBytes(32).toString('hex').toUpperCase().match(/../g).join(':');
    this.send({
      '@type': 'InitialSetup',
      ufrag: 'peer',
      pwd: randomBytes(12).toString('hex'),
      renomination: false,
      fingerprints: [{hash: 'sha-256', setup: this.caller ? 'actpass' : 'active', fingerprint}]
    });
  }

  offer(contents) {
    const exchangeId = `${this.user.id}-${++this.exchangeId}`;
    this.offers.add(exchangeId);
    this.send({'@type': 'NegotiateChannels', exchangeId, contents});
  }

  sendCandidates() {
    if(this.sentCandidates) return;
    this.sentCandidates = true;
    this.send({
      '@type': 'Candidates',
      ufrag: 'peer',
      candidates: [{sdpString: 'candidate:1 1 udp 2122260223 192.0.2.20 50000 typ host', sdpMid: '0', sdpMLineIndex: 0}]
    });
  }

  /** Answers the app's offers, and offers this side's audio once when the app called. */
  negotiate(message) {
    if(message['@type'] === 'InitialSetup' && !this.sentSetup) {
      this.setup();
    } else if(message['@type'] === 'NegotiateChannels') {
      const {exchangeId, contents} = message;
      if(!this.offers.delete(exchangeId)) {
        const answer = {'@type': 'NegotiateChannels', exchangeId, contents};
        if(this.deferAnswers) {
          this.heldAnswers.push(answer);
        } else {
          this.send(answer);
        }
        if(!this.caller && !this.offered) {
          this.offered = true;
          this.offer([AUDIO]);
        }
      }
      this.sendCandidates();
    }
  }

  flushAnswers() {
    for(const answer of this.heldAnswers.splice(0)) {
      this.send(answer);
    }
  }

  setMedia(changes) {
    Object.assign(this.media, changes);
    this.send(this.media);
  }

  mute(muted = true) {
    this.setMedia({muted});
  }

  startVideo() {
    this.offer([AUDIO, VIDEO]);
    this.setMedia({videoState: 'active'});
  }
}
