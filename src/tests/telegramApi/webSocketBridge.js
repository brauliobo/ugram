import {WebSocketServer} from 'ws';

/** Serves a `TelegramServer` to an app in a real browser, over sockets to this process. */
export async function serveWebSocket(server) {
  const sockets = new WebSocketServer({host: '127.0.0.1', port: 0});
  sockets.on('connection', (socket, {url}) => {
    if(url === '/control') {
      socket.on('message', (data) => server.fail(new Error(JSON.parse(data).fail)));
      return;
    }

    let connection;
    socket.on('message', (data) => {
      const message = JSON.parse(data);
      if(connection) {
        server.receive(connection, message.msgId, new Uint8Array(Buffer.from(message.body, 'hex')));
        return;
      }

      if(server.refusedDcs.has(message.dcId)) {
        socket.removeAllListeners('message');
        server.refusedConnections.add(message.dcId);
        socket.send(JSON.stringify({online: false}));
        socket.close();
        return;
      }
      connection = {...message, send: (msgId, bytes) => socket.send(JSON.stringify({msgId, body: Buffer.from(bytes).toString('hex')}))};
      const connectivity = (online) => socket.send(JSON.stringify({online}));
      const disconnect = server.connect(connection);
      server.connectivity.add(connectivity);
      if(!server.online) connectivity(false);
      socket.on('close', () => {
        disconnect();
        server.connectivity.delete(connectivity);
      });
    });
  });
  await new Promise((resolve) => sockets.once('listening', resolve));

  return {
    port: sockets.address().port,
    close() {
      sockets.clients.forEach((socket) => socket.terminate());
      sockets.close();
    }
  };
}
