import {randomBytes} from 'node:crypto';
import {mediaOf} from '../world/media';
import {callsOf} from '../world/calls';

function phoneCall({server, world, me}, call) {
  const calls = callsOf(server);
  return {_: 'phone.phoneCall', phone_call: calls.view(call, me), users: [world.userView(me, calls.otherSide(call, me))]};
}

const callOf = (input, {server, me, error}) => callsOf(server).find(input, me, error);

export default {
  'messages.getDhConfig'({random_length}, {server}) {
    const random = new Uint8Array(randomBytes(random_length));
    return {_: 'messages.dhConfig', g: 3, p: new Uint8Array(Buffer.from(callsOf(server).prime.toString(16), 'hex')), version: 1, random};
  },
  'messages.deletePhoneCallHistory'({pFlags}, {world, me}) {
    const calls = world.account(me).messages.filter((message) => message.action?._ === 'messageActionPhoneCall');
    const messages = calls.map((message) => message.id);
    const {pts, ptsCount} = world.delete(me, messages, pFlags.revoke);
    return {_: 'messages.affectedFoundMessages', messages, pts, pts_count: ptsCount, offset: 0};
  },
  'phone.getCallConfig'() {
    return {_: 'dataJSON', data: '{}'};
  },
  'phone.requestCall'(params, context) {
    const {server, world, me, error} = context;
    const participantId = world.peerFromInput(me, params.user_id, error).user_id;
    if(world.users.get(participantId).callsPrivate) throw error('USER_PRIVACY_RESTRICTED');
    return phoneCall(context, callsOf(server).request(me, participantId, params));
  },
  'phone.receivedCall'({peer}, context) {
    callsOf(context.server).received(callOf(peer, context));
    return true;
  },
  'phone.acceptCall'({peer, g_b}, context) {
    const call = callOf(peer, context);
    if(call.state === 'discarded') throw context.error('CALL_ALREADY_DECLINED');
    if(call.state !== 'waiting') throw context.error('CALL_ALREADY_ACCEPTED');
    callsOf(context.server).accept(call, g_b);
    return phoneCall(context, call);
  },
  'phone.confirmCall'({peer, g_a, key_fingerprint}, context) {
    const call = callOf(peer, context);
    callsOf(context.server).confirm(call, g_a, key_fingerprint);
    return phoneCall(context, call);
  },
  'phone.discardCall'({peer, reason, duration}, context) {
    const {server, me} = context;
    return server.updates(me, callsOf(server).discard(callOf(peer, context), me, {reason, duration}));
  },
  'phone.sendSignalingData'({peer, data}, context) {
    callsOf(context.server).signal(callOf(peer, context), context.me, data);
    return true;
  },
  'phone.saveCallDebug'({peer, debug}, context) {
    callOf(peer, context).debugReports.push(JSON.parse(debug.data));
    return !callsOf(context.server).requestLog;
  },
  'phone.setCallRating'({peer, rating, comment}, context) {
    callOf(peer, context).feedback = {rating, comment};
    return context.server.updates(context.me, []);
  },
  'phone.saveCallLog'({peer, file}, context) {
    const call = callOf(peer, context);
    call.log = mediaOf(context.world).assembleUpload(context.me, file, context.error);
    return true;
  }
};
