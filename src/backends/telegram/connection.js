import {ConnectionState} from '@backend/model/kinds';
import {ConnectionStatus} from '@lib/mtproto/connectionStatus';

const states = {
  [ConnectionStatus.Connected]:  ConnectionState.CONNECTED,
  [ConnectionStatus.Connecting]: ConnectionState.CONNECTING,
  [ConnectionStatus.Closed]:     ConnectionState.CLOSED,
  [ConnectionStatus.TimedOut]:   ConnectionState.TIMED_OUT
};

export function connectionState(status) {
  return states[status];
}

export function networkStatus(connections) {
  let status = ConnectionState.CONNECTING;
  for(const [name, entry] of Object.entries(connections)) {
    if(!name.startsWith('NET-')) continue;
    const state = connectionState(entry.status);
    if(state === ConnectionState.CONNECTED) return {status: state, offline: false};
    if(state === ConnectionState.CLOSED || state === ConnectionState.TIMED_OUT) status = state;
  }
  return {status, offline: status !== ConnectionState.CONNECTING};
}
