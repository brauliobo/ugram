const fs   = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const {isPathInside} = require('./multimodalConstants');

const DIST_HOST = '127.0.0.1';
const DEFAULT_DIST_PORT = Number(process.env.UGRAM_DIST_PORT || 18181);
const PORT_BIND_RETRIES = 6;
const PORT_BIND_RETRY_DELAY_MS = 150;
const ASSET_CACHE_MAX_BYTES = 20 * 1024 * 1024;
const ASSET_CACHE_MAX_ENTRY_BYTES = 6 * 1024 * 1024;
const ENTRY_SCRIPT_RE = /<script[^>]+src=["']([^"']+\.js)["']/g;
const ENTRY_STYLE_RE = /<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"']+\.css)["']/g;
const NESTED_ROUTE_ASSET_RE = /^(?:chats|profiles|settings|archived|contacts|calls|search|folders|auth)\/(?:[^/]+\/)*?(assets\/.+|[^/]+\.(?:js|mjs|css|wasm|png|jpe?g|webp|svg|ico|woff2?|ttf|json|mp3|tgs|webmanifest)|version)$/i;
const HEAD_OPEN_RE = /<head\b[^>]*>/i;
const NON_SPA_PATHS = new Set(['version', 'version.json']);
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
  const assetCache = new Map();
  let assetCacheBytes = 0;

  async function readCachedAsset(targetPath) {
    const cached = assetCache.get(targetPath);
    if(cached) {
      assetCache.delete(targetPath);
      assetCache.set(targetPath, cached);
      return cached;
    }
    const stat = await fs.stat(targetPath);
    const resolvedPath = stat.isDirectory() ? path.join(targetPath, 'index.html') : targetPath;
    if(!isPathInside(resolvedPath, rootPath)) {
      return null;
    }
    const existingResolved = assetCache.get(resolvedPath);
    if(existingResolved) {
      return existingResolved;
    }
    let body = await fs.readFile(resolvedPath);
    const ext = path.extname(resolvedPath).toLowerCase();
    const baseName = path.basename(resolvedPath).toLowerCase();
    if(baseName === 'index.html') {
      const html = body.toString('utf8');
      if(!/<base\b/i.test(html) && HEAD_OPEN_RE.test(html)) {
        body = Buffer.from(html.replace(HEAD_OPEN_RE, '$&<base href="/">'), 'utf8');
      }
    }
    const isVolatile = ext === '.html' ||
      baseName.startsWith('sw') ||
      baseName === 'theme-hint.js' ||
      baseName === 'cold-snapshot.js' ||
      baseName === 'version' ||
      baseName === 'version.json';
    const entry = {
      resolvedPath,
      ext,
      isVolatile,
      body,
      etag: `"ugram-${path.basename(resolvedPath)}-${body.byteLength}"`,
      mimeType: getMimeType(resolvedPath)
    };
    if(body.byteLength <= ASSET_CACHE_MAX_ENTRY_BYTES) {
      while(assetCacheBytes + body.byteLength > ASSET_CACHE_MAX_BYTES && assetCache.size > 0) {
        const oldestKey = assetCache.keys().next().value;
        const oldest = assetCache.get(oldestKey);
        assetCache.delete(oldestKey);
        assetCacheBytes -= oldest.body.byteLength;
      }
      assetCache.set(resolvedPath, entry);
      assetCacheBytes += body.byteLength;
    }
    return entry;
  }

  async function prewarmEntryAssets() {
    try {
      const indexEntry = await readCachedAsset(path.join(rootPath, 'index.html'));
      void readCachedAsset(path.join(rootPath, 'theme-hint.js')).catch(() => {});
      void readCachedAsset(path.join(rootPath, 'cold-snapshot.js')).catch(() => {});
      if(!indexEntry) return;
      const html = indexEntry.body.toString('utf8');
      for(const match of html.matchAll(ENTRY_SCRIPT_RE)) {
        if(match[1]) {
          const rel = match[1].replace(/^\.?\//, '');
          void readCachedAsset(path.join(rootPath, rel)).catch(() => {});
        }
      }
      for(const match of html.matchAll(ENTRY_STYLE_RE)) {
        if(match[1]) {
          const rel = match[1].replace(/^\.?\//, '');
          void readCachedAsset(path.join(rootPath, rel)).catch(() => {});
        }
      }
    } catch(_err) {
      // Best-effort prewarm
    }
  }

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

      let entry;
      try {
        entry = await readCachedAsset(filePath);
      } catch(readErr) {
        // Fallback for nested Rails-style routes (/chats/:id, /settings/:section, etc.):
        // resolve static assets mistakenly requested relative to a route prefix, or serve index.html.
        if(readErr?.code === 'ENOENT') {
          const nestedAssetMatch = relativePath.match(NESTED_ROUTE_ASSET_RE);
          if(nestedAssetMatch) {
            const fallbackAssetPath = path.resolve(rootPath, nestedAssetMatch[1]);
            if(isPathInside(fallbackAssetPath, rootPath)) {
              entry = await readCachedAsset(fallbackAssetPath);
            }
          } else if(!path.extname(relativePath) && !NON_SPA_PATHS.has(relativePath.toLowerCase())) {
            entry = await readCachedAsset(path.join(rootPath, 'index.html'));
          }
        }
        if(!entry) {
          throw readErr;
        }
      }
      if(!entry) {
        res.writeHead(403).end('Forbidden');
        return;
      }

      const cacheControl = entry.isVolatile ? 'no-cache' : 'public, max-age=31536000, immutable';
      if(!entry.isVolatile && req.headers['if-none-match'] === entry.etag) {
        res.writeHead(304, {
          'ETag':          entry.etag,
          'Cache-Control': cacheControl
        }).end();
        return;
      }

      const headers = {
        'Content-Type':   entry.mimeType,
        'Content-Length': entry.body.byteLength,
        'Cache-Control':  cacheControl,
        'ETag':           entry.etag
      };
      if(entry.ext === '.html') {
        headers['Content-Security-Policy'] = DIST_CSP;
      }
      res.writeHead(200, headers);
      res.end(req.method === 'HEAD' ? undefined : entry.body);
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

  void prewarmEntryAssets();

  return {
    port,
    origin: `http://localhost:${port}`,
    close() {
      assetCache.clear();
      assetCacheBytes = 0;
      return new Promise((resolve) => server.close(() => resolve()));
    }
  };
}

module.exports = {DEFAULT_DIST_PORT, getMimeType, startDistServer};
