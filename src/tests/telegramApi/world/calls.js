import {DH_PRIME} from './callConstants';
import {peerUser} from './entities';

const registries = new WeakMap();

/** The calls of one mock network. */
export function callsOf(server) {
  let calls = registries.get(server);
  calls || registries.set(server, calls = new Calls(server));
  return calls;
}

const CONNECTION = {
  _: 'phoneConnectionWebrtc',
  pFlags: {stun: true},
  id: '1',
  ip: '192.0.2.10',
  ipv6: '2001:db8::10',
  port: 3478,
  username: 'user',
  password: 'password'
};

/**
 * Private calls between two accounts. A side is the app, which gets pushed updates, or a
 * scripted peer registered in `peers`, which gets the same updates as plain objects.
 */
class Calls {
  list = new Map();
  peers = new Map();
  nextId = 7000001;
  /** The prime the clients are told to use. */
  prime = DH_PRIME;
  /** Telegram asks the clients for a debug report of the next discarded calls. */
  needDebug = false;

  constructor(server) {
    this.server = server;
    this.world = server.world;
  }

  find(input, viewerId, error) {
    const call = this.list.get(String(input.id));
    if(!call || String(input.access_hash) !== this.world.accessHash(viewerId, call.id)) {
      throw error('CALL_PEER_INVALID');
    }
    return call;
  }

  otherSide(call, userId) {
    return userId === call.adminId ? call.participantId : call.adminId;
  }

  push(userId, update) {
    const peer = this.peers.get(userId);
    peer ? queueMicrotask(() => peer.receive(update)) : this.server.deliver(userId, update);
  }

  notify(userId, call) {
    this.push(userId, {_: 'updatePhoneCall', phone_call: this.view(call, userId)});
  }

  request(adminId, participantId, {g_a_hash, protocol, pFlags}) {
    const id = String(this.nextId++);
    const call = {id, adminId, participantId, video: !!pFlags?.video, protocol, g_a_hash, state: 'waiting', debugReports: []};
    call.date = this.world.now;
    this.list.set(id, call);
    this.notify(participantId, call);
    return call;
  }

  received(call) {
    call.receiveDate = this.world.now;
    this.notify(call.adminId, call);
  }

  accept(call, g_b) {
    Object.assign(call, {g_b, state: 'accepted'});
    this.notify(call.adminId, call);
  }

  confirm(call, g_a, key_fingerprint) {
    Object.assign(call, {g_a, key_fingerprint: String(key_fingerprint), state: 'active', startDate: this.world.now});
    this.notify(call.participantId, call);
  }

  signal(call, fromId, data) {
    this.push(this.otherSide(call, fromId), {_: 'updatePhoneCallSignalingData', phone_call_id: call.id, data});
  }

  /** Ends the call and leaves its service message in the chat. Returns the updates of `userId`. */
  discard(call, userId, {reason, duration = 0}) {
    if(call.state === 'discarded') {
      return [];
    }

    Object.assign(call, {state: 'discarded', reason, duration});
    this.notify(this.otherSide(call, userId), call);
    const action = {
      _: 'messageActionPhoneCall',
      pFlags: {...(call.video && {video: true})},
      call_id: call.id,
      reason,
      ...(duration && {duration})
    };
    this.world.send(call.adminId, peerUser(call.participantId), {action});
    return [{_: 'updatePhoneCall', phone_call: this.view(call, userId)}, this.world.account(userId).log.at(-1)];
  }

  view(call, viewerId) {
    const video = call.video && {video: true};
    if(call.state === 'discarded') {
      const {id, reason, duration} = call;
      const pFlags = {...video, need_debug: this.needDebug, need_rating: this.needRating};
      return {_: 'phoneCallDiscarded', pFlags, id, reason, ...(duration && {duration})};
    }

    const view = {
      pFlags: {...video},
      id: call.id,
      access_hash: this.world.accessHash(viewerId, call.id),
      date: call.date,
      admin_id: call.adminId,
      participant_id: call.participantId,
      protocol: call.protocol
    };
    const admin = viewerId === call.adminId;
    if(call.state === 'active') {
      Object.assign(view.pFlags, {p2p_allowed: true});
      return {
        _: 'phoneCall',
        ...view,
        g_a_or_b: admin ? call.g_b : call.g_a,
        key_fingerprint: call.key_fingerprint,
        connections: [CONNECTION],
        start_date: call.startDate
      };
    }
    if(!admin && call.state === 'waiting') {
      return {_: 'phoneCallRequested', ...view, g_a_hash: call.g_a_hash};
    }
    if(admin && call.state === 'accepted') {
      return {_: 'phoneCallAccepted', ...view, g_b: call.g_b};
    }
    return {_: 'phoneCallWaiting', ...view, ...(call.receiveDate && {receive_date: call.receiveDate})};
  }
}
