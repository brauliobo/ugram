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
  const routed = new Set(globalThis.__playwrightFetchUrls);
  globalThis.fetch = self.fetch = async(input, init) => {
    const base = typeof document !== 'undefined' ? document.baseURI : location.href;
    const url = new URL(input.url ?? input, base);
    sameOrigin(url) || routed.has(url.href) || refuse('fetch', url);
    return serve && url.protocol === 'http:' ? serve(url) : fetch(input, init);
  };
  const {open} = XMLHttpRequest.prototype;
  XMLHttpRequest.prototype.open = function(method, url, ...args) {
    const base = typeof document !== 'undefined' ? document.baseURI : location.href;
    sameOrigin(new URL(url, base)) || refuse('XMLHttpRequest', url);
    return open.call(this, method, url, ...args);
  };
}
