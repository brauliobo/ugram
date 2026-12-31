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
      server.connect(connection);
      server.connectivity.add(connectivity);
      return (msgId, body) => later(() => server.receive(connection, msgId, body));
    }
  };
}
