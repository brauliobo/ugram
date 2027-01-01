import {peerKey, peerUser} from './entities';

export function ephemeralMessages(world, me, peer) {
  const inbox = world.account(me).ephemeral ??= new Map();
  const key = peerKey(peer);
  if(!inbox.has(key)) inbox.set(key, new Map());
  return inbox.get(key);
}

export function sendEphemeral(world, me, peer, from, receiver, message, fields = {}) {
  const account = world.account(me);
  account.nextEphemeralId ??= 1;
  const view = {
    _: 'ephemeralMessage', pFlags: {out: from === me}, id: account.nextEphemeralId++,
    from_id: peerUser(from), peer_id: peer, receiver_id: receiver, date: world.now, message, ...fields
  };
  ephemeralMessages(world, me, peer).set(view.id, view);
  const update = {_: 'updateNewEphemeralMessage', message: view};
  world.publish(me, update);
  return update;
}

export function editEphemeral(world, me, peer, id, text) {
  const message = ephemeralMessages(world, me, peer).get(id);
  message.message = text;
  const update = {_: 'updateEditEphemeralMessage', message};
  world.publish(me, update);
  return update;
}

export function deleteEphemeral(world, me, peer, id) {
  ephemeralMessages(world, me, peer).delete(id);
  world.publish(me, {_: 'updateDeleteEphemeralMessages', peer, ids: [id]});
}
