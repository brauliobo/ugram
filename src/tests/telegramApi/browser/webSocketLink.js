import bytesToHex from '@helpers/bytes/bytesToHex';
import bytesFromHex from '@helpers/bytes/bytesFromHex';

/** Connects the app to the server of the test process; see `webSocketBridge.js`. */
export function webSocketLink(url) {
  const Socket = WebSocket;
  const open = (path) => {
    const socket = new Socket(url + path);
    const opened = new Promise((resolve) => socket.addEventListener('open', resolve, {once: true}));
    return {socket, send: (data) => opened.then(() => socket.send(JSON.stringify(data)))};
  };
  const control = open('/control');

  return {
    fail: (error) => control.send({fail: error.message}),
    connect(info, receive, connectivity) {
      const {socket, send} = open('/mtproto');
      socket.addEventListener('message', ({data}) => {
        const {online, msgId, body} = JSON.parse(data);
        online === undefined ? receive(msgId, bytesFromHex(body)) : connectivity(online);
      });
      send(info);
      const deliver = (msgId, body) => send({msgId, body: bytesToHex(body)});
      deliver.close = () => socket.close();
      return deliver;
    }
  };
}
