const fs   = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const {isPathInside} = require('./multimodalConstants');

const DIST_HOST = '127.0.0.1';
const DEFAULT_DIST_PORT = Number(process.env.UGRAM_DIST_PORT || 18181);
const PORT_BIND_RETRIES = 6;
const PORT_BIND_RETRY_DELAY_MS = 150;
const DIST_CSP = [
  'default-src \'self\' blob: data: https: wss:',
  'script-src \'self\' \'wasm-unsafe-eval\' blob:',
  'style-src \'self\' \'unsafe-inline\' blob:',
  'img-src \'self\' blob: data: https:',
  'media-src \'self\' blob: data: https: http://127.0.0.1:*',
  'font-src \'self\' data: blob:',
  'worker-src \'self\' blob:',
  'connect-src \'self\' https: wss: ws: blob: data: http://127.0.0.1:* http://localhost:*',
  'frame-src \'self\' https: blob: data:'
].join('; ');

const MIME_TYPES = {
  '.css':         'text/css; charset=utf-8',
  '.gif':         'image/gif',
  '.html':        'text/html; charset=utf-8',
  '.ico':         'image/x-icon',
  '.jpeg':        'image/jpeg',
  '.jpg':         'image/jpeg',
  '.js':          'text/javascript; charset=utf-8',
  '.json':        'application/json; charset=utf-8',
  '.map':         'application/json; charset=utf-8',
  '.mjs':         'text/javascript; charset=utf-8',
  '.mp3':         'audio/mpeg',
  '.mp4':         'video/mp4',
  '.ogg':         'audio/ogg',
  '.otf':         'font/otf',
  '.png':         'image/png',
  '.svg':         'image/svg+xml',
  '.tgs':         'application/octet-stream',
  '.ttf':         'font/ttf',
  '.txt':         'text/plain; charset=utf-8',
  '.wasm':        'application/wasm',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.webm':        'video/webm',
  '.webp':        'image/webp',
  '.woff':        'font/woff',
  '.woff2':       'font/woff2',
  '.xml':         'application/xml; charset=utf-8'
};

function getMimeType(filePath) {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

function listenOnPort(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.removeListener('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve(server.address().port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, DIST_HOST);
  });
}

async function startDistServer({distPath, preferredPort = DEFAULT_DIST_PORT} = {}) {
  const rootPath = path.resolve(distPath);

  const server = http.createServer(async(req, res) => {
    if(req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405).end();
      return;
    }

    try {
      const url          = new URL(req.url || '/', `http://${DIST_HOST}`);
      const pathname     = decodeURIComponent(url.pathname);
      const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const filePath     = path.normalize(path.join(rootPath, relativePath));

      if(!isPathInside(filePath, rootPath)) {
        res.writeHead(403).end('Forbidden');
        return;
      }

      const stat       = await fs.stat(filePath);
      const targetPath = stat.isDirectory() ? path.join(filePath, 'index.html') : filePath;
      if(!isPathInside(targetPath, rootPath)) {
        res.writeHead(403).end('Forbidden');
        return;
      }

      const body = await fs.readFile(targetPath);
      const ext  = path.extname(targetPath).toLowerCase();
      const headers = {
        'Content-Type':   getMimeType(targetPath),
        'Content-Length': body.byteLength,
        'Cache-Control':  ext === '.html' || path.basename(targetPath).startsWith('sw') ? 'no-cache' : 'public, max-age=31536000, immutable'
      };
      if(ext === '.html') {
        headers['Content-Security-Policy'] = DIST_CSP;
      }
      res.writeHead(200, headers);
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch(error) {
      res.writeHead(404).end('Not found');
    }
  });

  let port;
  for(let attempt = 0; attempt <= PORT_BIND_RETRIES; ++attempt) {
    try {
      port = await listenOnPort(server, preferredPort);
      break;
    } catch(error) {
      if(preferredPort !== 0 && error?.code === 'EADDRINUSE') {
        if(attempt < PORT_BIND_RETRIES) {
          await new Promise((resolve) => setTimeout(resolve, PORT_BIND_RETRY_DELAY_MS));
          continue;
        }
        port = await listenOnPort(server, 0);
        break;
      }
      throw error;
    }
  }

  return {
    port,
    origin: `http://localhost:${port}`,
    close() {
      return new Promise((resolve) => server.close(() => resolve()));
    }
  };
}

module.exports = {DEFAULT_DIST_PORT, getMimeType, startDistServer};
