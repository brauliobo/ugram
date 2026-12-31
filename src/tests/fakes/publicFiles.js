import {readFile} from 'node:fs/promises';
import {join, extname} from 'node:path';

const TYPES = {'.svg': 'image/svg+xml', '.json': 'application/json', '.wav': 'audio/wav', '.mp3': 'audio/mpeg'};

/** What the app's own web server serves: the files of `public/`. */
export async function staticFile(url) {
  const body = await readFile(join(process.cwd(), 'public', decodeURIComponent(url.pathname))).catch(() => undefined);
  return new Response(body, {status: body ? 200 : 404, headers: {'content-type': TYPES[extname(url.pathname)] ?? 'application/octet-stream'}});
}
