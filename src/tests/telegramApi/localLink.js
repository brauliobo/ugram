/** Connects the app to a server in the same realm; delivery takes an event loop turn, like a socket. */
export function localLink(server) {
  const wire = new MessageChannel();
  const queue = [];
  wire.port1.onmessage = () => queue.shift()();
  const later = (deliver) => {
    queue.push(deliver);
    wire.port2.postMessage(0);
  };

  return {
    fail: (error) => server.fail(error),
    connect(info, receive, connectivity) {
      const connection = {...info, send: (messageId, bytes) => later(() => receive(messageId, bytes.slice()))};
      const disconnect = server.connect(connection);
      server.connectivity.add(connectivity);
      const send = (msgId, body) => later(() => server.receive(connection, msgId, body));
      send.close = () => {
        disconnect();
        server.connectivity.delete(connectivity);
      };
      return send;
    }
  };
}
