import safePlay from '@helpers/dom/safePlay';
import {getPlatformMediaTranscode} from '@/ugram/platform';

export function isAudioOnlyVideoDecode(video) {
  return Boolean(video && video.readyState >= 1 && video.videoWidth === 0 && video.videoHeight === 0);
}

export function isUnsupportedVideoError(video) {
  const code = video?.error?.code;
  return code === 3 || code === 4;
}

export function buildTranscodeUrl(streamUrl, startSeconds = 0) {
  const url = new URL(streamUrl);
  const safeStart = Number.isFinite(startSeconds) && startSeconds > 0
    ? Math.floor(startSeconds * 100) / 100
    : 0;
  if(safeStart > 0) {
    url.searchParams.set('t', String(safeStart));
  } else {
    url.searchParams.delete('t');
  }
  return url.toString();
}

export function getEffectiveMediaDuration(media) {
  const transcodeDuration = media?._ugramTranscode?.duration;
  if(Number.isFinite(transcodeDuration) && transcodeDuration > 0) {
    return transcodeDuration;
  }
  const rawDuration = media?.duration;
  return Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 0;
}

export function getEffectiveMediaCurrentTime(media) {
  const rawTime = Number.isFinite(media?.currentTime) ? media.currentTime : 0;
  const transcode = media?._ugramTranscode;
  if(transcode) {
    const baseTime = Number.isFinite(transcode.baseTime) ? transcode.baseTime : 0;
    const effective = baseTime + rawTime;
    return transcode.duration > 0 ? Math.min(effective, transcode.duration) : effective;
  }
  return rawTime;
}

function parseTotalFromContentRange(header) {
  if(typeof header !== 'string') {
    return 0;
  }
  const match = /bytes\s+\d+-\d+\/(\d+)/i.exec(header.trim());
  if(!match) {
    return 0;
  }
  const total = Number(match[1]);
  return Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
}

export function attachVideoCodecFallback({
  video,
  sourceUrl,
  mimeType = '',
  fileSize = 0,
  duration = 0,
  middleware,
  onTranscodeActive,
  onFallbackFailed
} = {}) {
  if(!video || !sourceUrl) {
    return {
      cleanup: () => {},
      isActive: () => false
    };
  }

  let disposed = false;
  let triggered = false;
  let active = false;
  let sessionId = null;
  let transcodeApi = null;
  let unsubRange = null;
  let activeController = null;
  let cachedBlob = null;
  let blobPromise = null;
  const activeControllers = new Set();

  const knownFileSize = Number.isFinite(Number(fileSize)) && Number(fileSize) > 0
    ? Math.floor(Number(fileSize))
    : 0;

  const detachProbeListeners = () => {
    video.removeEventListener('loadedmetadata', onMetadataOrData);
    video.removeEventListener('loadeddata', onMetadataOrData);
    video.removeEventListener('error', onProbeError);
  };

  const onTranscodedCanPlay = () => {
    video._ugramTranscoding = false;
  };

  const cleanup = () => {
    if(disposed) {
      return;
    }
    disposed = true;
    active = false;
    detachProbeListeners();
    video.removeEventListener('canplay', onTranscodedCanPlay);

    if(typeof unsubRange === 'function') {
      unsubRange();
      unsubRange = null;
    }

    for(const abortController of activeControllers) {
      try {
        abortController.abort();
      } catch(_error) {}
    }
    activeControllers.clear();

    cachedBlob = null;
    blobPromise = null;
    video._ugramTranscoding = false;

    if(activeController && video._ugramTranscode === activeController) {
      delete video._ugramTranscode;
    }
    activeController = null;

    if(sessionId && transcodeApi && typeof transcodeApi.closeSession === 'function') {
      const closingId = sessionId;
      sessionId = null;
      void Promise.resolve(transcodeApi.closeSession(closingId)).catch(() => {});
    }
  };

  const loadSourceBlob = async(signal) => {
    if(cachedBlob) {
      return cachedBlob;
    }
    if(!blobPromise) {
      blobPromise = fetch(sourceUrl, {signal}).then(async(res) => {
        if(!res.ok) {
          throw new Error(`Blob fetch failed: ${res.status}`);
        }
        const blob = await res.blob();
        cachedBlob = blob;
        return blob;
      }).catch((error) => {
        blobPromise = null;
        throw error;
      });
    }
    return blobPromise;
  };

  const reportChunkFailure = async(uploadUrl, status) => {
    if(disposed) {
      return;
    }
    try {
      await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          'X-Status': String(status || 500)
        }
      });
    } catch(_error) {}
  };

  const handleRangeRequest = async(payload) => {
    if(disposed || !payload || payload.sessionId !== sessionId || !payload.uploadUrl) {
      return;
    }

    const {start, end, uploadUrl} = payload;
    const abortController = typeof AbortController === 'function' ? new AbortController() : null;
    const signal = abortController?.signal;
    if(abortController) {
      activeControllers.add(abortController);
    }

    try {
      let bytes;
      let status = 206;
      let totalSize = knownFileSize;
      let contentRange = '';

      if(sourceUrl.startsWith('blob:')) {
        const blob = await loadSourceBlob(signal);
        totalSize = blob.size || knownFileSize;
        if(start >= totalSize) {
          await reportChunkFailure(uploadUrl, 416);
          return;
        }
        const actualEnd = Math.min(end, totalSize - 1);
        const sliced = blob.slice(start, actualEnd + 1);
        bytes = await sliced.arrayBuffer();
        contentRange = `bytes ${start}-${actualEnd}/${totalSize}`;
      } else {
        const res = await fetch(sourceUrl, {
          headers: {
            Range: `bytes=${start}-${end}`
          },
          signal
        });

        if(!res.ok) {
          await reportChunkFailure(uploadUrl, res.status || 502);
          return;
        }

        const headerRange = res.headers?.get?.('Content-Range') || '';
        const headerLength = Number(res.headers?.get?.('Content-Length') || 0);
        const totalFromRange = parseTotalFromContentRange(headerRange);
        bytes = await res.arrayBuffer();

        if(totalFromRange > 0) {
          totalSize = totalFromRange;
        } else if(res.status === 200 && headerLength > 0) {
          totalSize = Math.floor(headerLength);
        } else if(res.status === 200 && bytes.byteLength > 0) {
          totalSize = bytes.byteLength;
        }

        const requestedLen = Math.max(0, end - start + 1);
        if(res.status === 200 && bytes.byteLength > requestedLen && requestedLen > 0) {
          bytes = bytes.slice(start, Math.min(end + 1, bytes.byteLength));
        }

        const actualEnd = bytes.byteLength > 0 ? start + bytes.byteLength - 1 : start;
        if(!totalSize) {
          totalSize = actualEnd + 1;
        }
        status = 206;
        contentRange = `bytes ${start}-${actualEnd}/${totalSize}`;
      }

      if(disposed) {
        return;
      }

      await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-Status': String(status),
          'X-Total-Size': String(totalSize || 0),
          'X-Content-Range': contentRange
        },
        body: bytes,
        signal
      });
    } catch(_error) {
      await reportChunkFailure(uploadUrl, 500);
    } finally {
      if(abortController) {
        activeControllers.delete(abortController);
      }
    }
  };

  const activateFallback = async(reason) => {
    if(triggered || disposed) {
      return false;
    }

    const api = getPlatformMediaTranscode();
    if(
      !api ||
      typeof api.isAvailable !== 'function' ||
      typeof api.createSession !== 'function' ||
      typeof api.closeSession !== 'function' ||
      typeof api.onRangeRequest !== 'function'
    ) {
      return false;
    }

    triggered = true;
    detachProbeListeners();
    video._ugramTranscoding = true;

    const startTime = Math.max(0, Math.floor(Number.isFinite(video.currentTime) ? video.currentTime : 0));
    const wasPlaying = !video.paused || (reason === 'media-error' && Boolean(video.autoplay));
    const knownDuration = (Number.isFinite(duration) && duration > 0)
      ? duration
      : (Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0);

    let available = false;
    try {
      available = Boolean(await api.isAvailable());
    } catch(_error) {
      available = false;
    }

    if(!available || disposed) {
      video._ugramTranscoding = false;
      if(!disposed && reason === 'media-error') {
        onFallbackFailed?.();
      }
      return false;
    }

    let session = null;
    try {
      session = await api.createSession({
        mimeType: mimeType || '',
        fileSize: knownFileSize,
        duration: knownDuration
      });
    } catch(_error) {
      session = null;
    }

    if(disposed) {
      if(session?.ok && session.sessionId) {
        void Promise.resolve(api.closeSession(session.sessionId)).catch(() => {});
      }
      video._ugramTranscoding = false;
      return false;
    }

    if(!session?.ok || !session.sessionId || !session.streamUrl) {
      video._ugramTranscoding = false;
      if(reason === 'media-error') {
        onFallbackFailed?.();
      }
      return false;
    }

    sessionId = session.sessionId;
    transcodeApi = api;
    active = true;
    unsubRange = api.onRangeRequest((payload) => {
      void handleRangeRequest(payload);
    });

    const controller = {
      sessionId,
      streamUrl: session.streamUrl,
      duration: knownDuration,
      baseTime: startTime,
      seekTo(seconds, seekOptions = {}) {
        if(disposed) {
          return;
        }
        const numeric = Number(seconds);
        const maxSeek = controller.duration > 0 ? Math.max(0, controller.duration - 0.1) : Infinity;
        const clamped = Number.isFinite(numeric)
          ? Math.min(Math.max(0, numeric), maxSeek)
          : 0;
        const shouldPlay = seekOptions.autoplay !== undefined
          ? Boolean(seekOptions.autoplay)
          : !video.paused;
        controller.baseTime = clamped;
        video._ugramTranscoding = true;
        video.src = buildTranscodeUrl(session.streamUrl, clamped);
        video.load();
        if(shouldPlay) {
          safePlay(video);
        }
      },
      close() {
        cleanup();
      }
    };

    activeController = controller;
    video._ugramTranscode = controller;
    video.ignoreLeak = true;
    video.addEventListener('canplay', onTranscodedCanPlay);

    video.src = buildTranscodeUrl(session.streamUrl, startTime);
    video.load();
    if(wasPlaying) {
      safePlay(video);
    }

    onTranscodeActive?.(controller);
    return true;
  };

  function onMetadataOrData() {
    if(disposed || triggered) {
      return;
    }
    if(video.videoWidth > 0 && video.videoHeight > 0) {
      detachProbeListeners();
      return;
    }
    if(isAudioOnlyVideoDecode(video)) {
      void activateFallback('audio-only');
    }
  }

  function onProbeError() {
    if(disposed || triggered) {
      return;
    }
    if(isUnsupportedVideoError(video)) {
      void activateFallback('media-error');
    }
  }

  middleware?.onClean?.(cleanup);

  if(video.readyState >= 1) {
    if(video.videoWidth > 0 && video.videoHeight > 0) {
      return {
        cleanup,
        isActive: () => active
      };
    }
    if(isAudioOnlyVideoDecode(video)) {
      void activateFallback('audio-only');
      return {
        cleanup,
        isActive: () => active
      };
    }
  }

  video.addEventListener('loadedmetadata', onMetadataOrData);
  video.addEventListener('loadeddata', onMetadataOrData);
  video.addEventListener('error', onProbeError);

  return {
    cleanup,
    isActive: () => active
  };
}
