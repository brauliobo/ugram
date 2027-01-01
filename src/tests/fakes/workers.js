/**
 * `SharedWorker` and `Worker` for a realm without threads. `scripts` maps a script's file
 * name to what accepts a connection to it; as in a browser, a script that did not load
 * never answers. Messages are structured-cloned by real message ports.
 */
export function installWorkers(scripts) {
  const connect = (url) => {
    const {port1, port2} = new MessageChannel();
    port1.start();
    port2.start();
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
