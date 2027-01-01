/**
 * `SharedWorker` and `Worker` for a realm without threads. `scripts` maps a script's file
 * name to what accepts a connection to it; as in a browser, a script that did not load
 * never answers. Each port queues messages until its own side attaches a listener.
 */
function queueUntilListened(port) {
  const add = port.addEventListener.bind(port);
  port.addEventListener = (type, listener, options) => {
    add(type, listener, options);
    if(type === 'message') {
      port.start();
    }
  };
  return port;
}

export function installWorkers(scripts) {
  const connect = (url) => {
    const {port1, port2} = new MessageChannel();
    queueUntilListened(port1);
    queueUntilListened(port2);
    scripts[new URL(url, location.href).pathname.split('/').pop()]?.(port2);
    return port1;
  };

  globalThis.SharedWorker = class SharedWorker extends EventTarget {
    constructor(url) {
      super();
      this.port = connect(url);
    }
  };

  globalThis.Worker = function Worker(url) {
    const port = connect(url);
    port.terminate = () => port.close();
    return port;
  };
}
