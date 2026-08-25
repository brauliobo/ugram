import CALL_STATE from '@lib/calls/callState';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import RTMP_STATE from '@lib/calls/rtmpState';
import toHHMMSS from '@helpers/string/toHHMMSS';

export function privateCallStatus(instance) {
  if(instance.connectionState === CALL_STATE.CONNECTED) {
    return {duration: toHHMMSS(instance.duration, true), key: ''};
  }
  switch(instance.connectionState) {
    case CALL_STATE.PENDING:
      return {duration: '', key: instance.isOutgoing ? 'Call.StatusRinging' : 'Call.StatusCalling'};
    case CALL_STATE.REQUESTING:
      return {duration: '', key: 'Call.StatusRequesting'};
    case CALL_STATE.EXCHANGING_KEYS:
      return {duration: '', key: 'VoipExchangingKeys'};
    case CALL_STATE.CLOSED:
      return {duration: '', key: instance.connectedAt !== undefined ? 'Call.StatusEnded' : 'Call.StatusFailed'};
    default:
      return {duration: '', key: 'Call.StatusConnecting'};
  }
}

export function callPlateState(kind, instance) {
  if(!instance) return {closed: true, name: ''};
  if(kind === 'group') {
    if(instance.state === GROUP_CALL_STATE.CLOSED) return {closed: true, name: ''};
    if(instance.state === GROUP_CALL_STATE.CONNECTING) return {closed: false, name: 'connecting'};
    if(instance.state === GROUP_CALL_STATE.UNMUTED) return {closed: false, name: 'unmuted'};
    if(instance.state === GROUP_CALL_STATE.MUTED_BY_ADMIN) return {closed: false, name: 'muted-by-admin'};
    return {closed: false, name: 'muted'};
  }
  if(kind === 'rtmp') {
    return instance.state === RTMP_STATE.CLOSED ? {closed: true, name: ''} : {
      closed: false,
      name: instance.state === RTMP_STATE.PLAYING ? 'muted-by-admin' : 'connecting'
    };
  }
  if(instance.connectionState === CALL_STATE.CLOSED || instance.connectionState === CALL_STATE.CLOSING) {
    return {closed: true, name: ''};
  }
  if(instance.connectionState !== CALL_STATE.CONNECTED) return {closed: false, name: 'connecting'};
  return {closed: false, name: instance.isMuted ? 'muted' : 'unmuted'};
}
