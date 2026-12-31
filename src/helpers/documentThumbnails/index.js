import apiManagerProxy from '@lib/apiManagerProxy';
import {
  canGenerateDocumentThumbnail,
  classifyDocumentThumbnailKind,
  getDocumentExtension,
  getMaxAutoDownloadSize,
  MAX_CACHED_FILE_SIZE
} from '@helpers/documentThumbnails/classify';
import {
  clearDocumentThumbnailCache,
  deleteInFlightThumb,
  getInFlightThumb,
  getMemoryCachedThumb,
  getPersistentCachedThumb,
  makeThumbCacheKey,
  setInFlightThumb,
  setMemoryCachedThumb,
  setPersistentCachedThumb
} from '@helpers/documentThumbnails/cache';
import {
  blobToThumbnailDataUrl,
  renderTextCardThumbnail
} from '@helpers/documentThumbnails/canvasUtils';
import {extractAudioCoverArt} from '@helpers/documentThumbnails/audioCoverExtractor';
import {
  extractCbzThumbnailData,
  extractEpubThumbnailData,
  extractOdfThumbnailData,
  extractOoxmlThumbnailData
} from '@helpers/documentThumbnails/zipExtractors';
import {renderPdfFirstPageThumbnail} from '@helpers/documentThumbnails/pdfRenderer';
import {extractVideoThumbnailDataUrl} from '@helpers/documentThumbnails/videoExtractor';
import backend from '@backend';

const MAX_CONCURRENT_GENERATIONS = 2;
const TEXT_PREVIEW_SLICE_BYTES = 8192;

const generationQueue = [];
let activeGenerations = 0;

function runNextGeneration() {
  while(activeGenerations < MAX_CONCURRENT_GENERATIONS && generationQueue.length) {
    const job = generationQueue.shift();
    if(!job) {
      continue;
    }
    activeGenerations++;
    job().finally(() => {
      activeGenerations = Math.max(0, activeGenerations - 1);
      runNextGeneration();
    });
  }
}

function enqueueGeneration(task) {
  return new Promise((resolve, reject) => {
    generationQueue.push(async() => {
      try {
        resolve(await task());
      } catch(err) {
        reject(err);
      }
    });
    runNextGeneration();
  });
}

async function readBlobBytes(blob) {
  if(blob instanceof Uint8Array) {
    return blob;
  }
  if(typeof blob.arrayBuffer === 'function') {
    return new Uint8Array(await blob.arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result));
    reader.onerror = () => reject(reader.error || new Error('READ_FAILED'));
    reader.readAsArrayBuffer(blob);
  });
}

async function fetchDocumentBlob({doc, kind, managers, queueId, autoDownload, getCacheContextImpl}) {
  const getCacheContext = getCacheContextImpl || ((d) => apiManagerProxy?.getCacheContext?.(d));
  const cacheContext = getCacheContext(doc);

  if(cacheContext?.url) {
    if(kind === 'video') {
      return {videoUrl: cacheContext.url};
    }
    try {
      const response = await fetch(cacheContext.url);
      if(response.ok) {
        return {blob: await response.blob()};
      }
    } catch(_err) {
      // Fall through to manager download
    }
  }

  const size = Number(doc.size || 0);
  if(size > MAX_CACHED_FILE_SIZE) {
    return null;
  }

  const downloadDoc = backend.files.downloadDoc;
  if(typeof downloadDoc !== 'function') {
    return null;
  }

  if(cacheContext?.downloaded) {
    const blob = await downloadDoc(doc, queueId, true);
    return blob ? {blob} : null;
  }

  if(!autoDownload || size > getMaxAutoDownloadSize(kind)) {
    return null;
  }

  const blob = await downloadDoc(doc, queueId, false);
  return blob ? {blob} : null;
}

async function generateFromPayload({doc, kind, payload, size}) {
  if(!payload) {
    return null;
  }

  if(kind === 'video') {
    const source = payload.videoUrl || payload.blob;
    return extractVideoThumbnailDataUrl(source, size);
  }

  const blob = payload.blob;
  if(!blob) {
    return null;
  }

  if(kind === 'image') {
    return blobToThumbnailDataUrl(blob, size, {
      align: 'center',
      mimeType: doc.mime_type || blob.type || 'image/jpeg'
    });
  }

  if(kind === 'text') {
    const slice = typeof blob.slice === 'function' ? blob.slice(0, TEXT_PREVIEW_SLICE_BYTES) : blob;
    const bytes = await readBlobBytes(slice);
    const decoded = new TextDecoder('utf-8', {fatal: false}).decode(bytes);
    const lines = decoded.split(/\r?\n/).slice(0, 14);
    const ext = getDocumentExtension(doc);
    return renderTextCardThumbnail({
      title: doc.file_name || '',
      lines,
      badge: ext || 'TXT',
      size
    });
  }

  const uint8 = await readBlobBytes(blob);
  if(!uint8 || !uint8.length) {
    return null;
  }

  if(kind === 'pdf') {
    return renderPdfFirstPageThumbnail(uint8, size);
  }

  if(kind === 'epub') {
    const extracted = extractEpubThumbnailData(uint8);
    if(!extracted) {
      return null;
    }
    if(extracted.imageBytes) {
      return blobToThumbnailDataUrl(extracted.imageBytes, size, {
        align: 'top',
        mimeType: extracted.mimeType
      });
    }
    if(extracted.textFallback) {
      return renderTextCardThumbnail({
        ...extracted.textFallback,
        size
      });
    }
    return null;
  }

  if(kind === 'ooxml') {
    const extracted = extractOoxmlThumbnailData(uint8);
    if(!extracted?.imageBytes) {
      return null;
    }
    return blobToThumbnailDataUrl(extracted.imageBytes, size, {
      align: 'top',
      mimeType: extracted.mimeType
    });
  }

  if(kind === 'odf') {
    const extracted = extractOdfThumbnailData(uint8);
    if(!extracted?.imageBytes) {
      return null;
    }
    return blobToThumbnailDataUrl(extracted.imageBytes, size, {
      align: 'top',
      mimeType: extracted.mimeType
    });
  }

  if(kind === 'cbz') {
    const extracted = extractCbzThumbnailData(uint8);
    if(!extracted?.imageBytes) {
      return null;
    }
    return blobToThumbnailDataUrl(extracted.imageBytes, size, {
      align: 'top',
      mimeType: extracted.mimeType
    });
  }

  if(kind === 'audio') {
    const extracted = extractAudioCoverArt(uint8);
    if(!extracted?.imageBytes) {
      return null;
    }
    return blobToThumbnailDataUrl(extracted.imageBytes, size, {
      align: 'center',
      mimeType: extracted.mimeType
    });
  }

  return null;
}

export function generateDocumentThumbnail({
  doc,
  managers,
  middleware,
  size = 108,
  queueId,
  autoDownload = true,
  _deps
} = {}) {
  if(!canGenerateDocumentThumbnail(doc)) {
    return Promise.resolve(null);
  }

  const kind = classifyDocumentThumbnailKind(doc);
  const key = makeThumbCacheKey(doc.id, size);

  const memHit = getMemoryCachedThumb(key);
  if(memHit !== undefined) {
    return Promise.resolve(memHit);
  }

  const inFlight = getInFlightThumb(key);
  if(inFlight) {
    return inFlight;
  }

  const promise = (async() => {
    try {
      const persisted = await getPersistentCachedThumb(key);
      if(persisted) {
        setMemoryCachedThumb(key, persisted);
        return persisted;
      }

      if(typeof middleware === 'function' && !middleware()) {
        return null;
      }

      const dataUrl = await enqueueGeneration(async() => {
        if(typeof middleware === 'function' && !middleware()) {
          return null;
        }
        const payload = _deps?.fetchPayload
          ? await _deps.fetchPayload({doc, kind, managers, queueId, autoDownload})
          : await fetchDocumentBlob({
            doc,
            kind,
            managers,
            queueId,
            autoDownload,
            getCacheContextImpl: _deps?.getCacheContext
          });

        if(!payload || (typeof middleware === 'function' && !middleware())) {
          return null;
        }

        return _deps?.generateFromPayload
          ? await _deps.generateFromPayload({doc, kind, payload, size})
          : await generateFromPayload({doc, kind, payload, size});
      });

      if(dataUrl) {
        setMemoryCachedThumb(key, dataUrl);
        void setPersistentCachedThumb(key, dataUrl);
      }
      return dataUrl || null;
    } catch(_err) {
      return null;
    } finally {
      deleteInFlightThumb(key);
    }
  })();

  setInFlightThumb(key, promise);
  return promise;
}

export {
  canGenerateDocumentThumbnail,
  classifyDocumentThumbnailKind,
  clearDocumentThumbnailCache
};
