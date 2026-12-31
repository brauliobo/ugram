import {readFile} from 'node:fs/promises';
import {join, extname} from 'node:path';

const TYPES = {'.svg': 'image/svg+xml', '.json': 'application/json', '.wav': 'audio/wav', '.mp3': 'audio/mpeg'};

/** What the app's own web server serves: the files of `public/`. */
async function staticFile(url) {
  const body = await readFile(join(process.cwd(), 'public', decodeURIComponent(url.pathname))).catch(() => undefined);
  return new Response(body, {status: body ? 200 : 404, headers: {'content-type': TYPES[extname(url.pathname)] ?? 'application/octet-stream'}});
}

/** A test never leaves the process: any socket, fetch or XHR to another origin fails it. */
export function blockNetwork(fail) {
  const refuse = (kind, url) => {
    const error = new Error(`Network access in a test: ${kind} ${url}`);
    fail(error);
    throw error;
  };
  const sameOrigin = (url) => url.origin === location.origin || ['blob:', 'data:'].includes(url.protocol);

  globalThis.WebSocket = window.WebSocket = class {
    constructor(url) {
      refuse('WebSocket', url);
    }
  };
  const {fetch} = globalThis;
  globalThis.fetch = window.fetch = async(input, init) => {
    const url = new URL(input.url ?? input, location.href);
    sameOrigin(url) || refuse('fetch', url);
    return url.protocol === 'http:' ? staticFile(url) : fetch(input, init);
  };
  const {open} = XMLHttpRequest.prototype;
  XMLHttpRequest.prototype.open = function(method, url, ...args) {
    sameOrigin(new URL(url, location.href)) || refuse('XMLHttpRequest', url);
    return open.call(this, method, url, ...args);
  };
}
