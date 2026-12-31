/**
 * A test never leaves the process: any socket, fetch or XHR to another origin fails it.
 * `serve` answers a same origin fetch where no web server does.
 */
export function blockNetwork(fail, serve) {
  const refuse = (kind, url) => {
    const error = new Error(`Network access in a test: ${kind} ${url}`);
    fail(error);
    throw error;
  };
  const sameOrigin = (url) => url.origin === location.origin || ['blob:', 'data:'].includes(url.protocol);

  globalThis.WebSocket = self.WebSocket = class {
    constructor(url) {
      refuse('WebSocket', url);
    }
  };
  const {fetch} = globalThis;
  globalThis.fetch = self.fetch = async(input, init) => {
    const url = new URL(input.url ?? input, location.href);
    sameOrigin(url) || refuse('fetch', url);
    return serve && url.protocol === 'http:' ? serve(url) : fetch(input, init);
  };
  const {open} = XMLHttpRequest.prototype;
  XMLHttpRequest.prototype.open = function(method, url, ...args) {
    sameOrigin(new URL(url, location.href)) || refuse('XMLHttpRequest', url);
    return open.call(this, method, url, ...args);
  };
}
