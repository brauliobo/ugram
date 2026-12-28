export const DEFAULT_RINGTONE_MAX_DURATION = 5;
export const DEFAULT_RINGTONE_MAX_SIZE = 300 * 1024;
export const DEFAULT_RINGTONE_MAX_COUNT = 100;

export const ALLOWED_RINGTONE_MIME_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/mp4',
  'audio/m4a',
  'audio/aac',
  'audio/webm',
  'audio/flac'
]);

export const ALLOWED_RINGTONE_EXTENSIONS = new Set([
  'mp3',
  'ogg',
  'oga',
  'wav',
  'm4a',
  'aac',
  'webm',
  'flac'
]);

export function getRingtoneLimits(appConfig) {
  const maxDuration = Number(appConfig?.ringtone_duration_max);
  const maxSize = Number(appConfig?.ringtone_size_max);
  const maxCount = Number(appConfig?.ringtone_saved_count_max);
  return {
    maxDuration: Number.isFinite(maxDuration) && maxDuration > 0 ? maxDuration : DEFAULT_RINGTONE_MAX_DURATION,
    maxSize: Number.isFinite(maxSize) && maxSize > 0 ? maxSize : DEFAULT_RINGTONE_MAX_SIZE,
    maxCount: Number.isFinite(maxCount) && maxCount > 0 ? maxCount : DEFAULT_RINGTONE_MAX_COUNT
  };
}

export function isAllowedRingtoneFile(file) {
  if(!file) {
    return false;
  }
  const rawType = typeof file.type === 'string' ? file.type.split(';')[0].trim().toLowerCase() : '';
  if(rawType) {
    if(ALLOWED_RINGTONE_MIME_TYPES.has(rawType) || rawType.startsWith('audio/')) {
      return true;
    }
    return false;
  }
  const name = typeof file.name === 'string' ? file.name.trim().toLowerCase() : '';
  const dotIdx = name.lastIndexOf('.');
  if(dotIdx <= 0) {
    return false;
  }
  return ALLOWED_RINGTONE_EXTENSIONS.has(name.slice(dotIdx + 1));
}

export function validateRingtoneFile(file, limits = getRingtoneLimits(), durationSeconds) {
  if(!file || !file.size) {
    return {ok: false, code: 'empty_file'};
  }
  if(!isAllowedRingtoneFile(file)) {
    return {ok: false, code: 'invalid_type'};
  }
  if(file.size > limits.maxSize) {
    return {ok: false, code: 'size_too_big', maxSize: limits.maxSize, actualSize: file.size};
  }
  if(typeof durationSeconds === 'number' && Number.isFinite(durationSeconds) && durationSeconds > limits.maxDuration) {
    return {ok: false, code: 'duration_too_long', maxDuration: limits.maxDuration, actualDuration: durationSeconds};
  }
  return {ok: true};
}

export function getRingtoneName(doc) {
  if(!doc) {
    return '';
  }
  const attrs = Array.isArray(doc.attributes) ? doc.attributes : [];
  const fileNameAttr = attrs.find((attr) => attr && attr._ === 'documentAttributeFilename');
  const rawName = (typeof doc.file_name === 'string' && doc.file_name.trim()) ||
    (typeof fileNameAttr?.file_name === 'string' && fileNameAttr.file_name.trim()) ||
    '';
  if(rawName) {
    const dotIdx = rawName.lastIndexOf('.');
    return dotIdx > 0 ? rawName.slice(0, dotIdx) : rawName;
  }
  const audioAttr = attrs.find((attr) => attr && attr._ === 'documentAttributeAudio');
  if(typeof audioAttr?.title === 'string' && audioAttr.title.trim()) {
    return audioAttr.title.trim();
  }
  return `Sound #${doc.id ?? ''}`.trim();
}

export function getRingtoneDuration(doc) {
  if(!doc) {
    return 0;
  }
  if(typeof doc.duration === 'number' && Number.isFinite(doc.duration) && doc.duration > 0) {
    return doc.duration;
  }
  const attrs = Array.isArray(doc.attributes) ? doc.attributes : [];
  const audioAttr = attrs.find((attr) => attr && attr._ === 'documentAttributeAudio');
  const duration = Number(audioAttr?.duration);
  return Number.isFinite(duration) && duration > 0 ? duration : 0;
}

export function formatRingtoneSize(bytes) {
  const size = Number(bytes);
  if(!Number.isFinite(size) || size <= 0) {
    return '';
  }
  if(size < 1024) {
    return `${Math.round(size)} B`;
  }
  if(size < 1024 * 1024) {
    return `${Math.round(size / 1024)} KB`;
  }
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRingtoneDuration(seconds) {
  const value = Number(seconds);
  if(!Number.isFinite(value) || value <= 0) {
    return '';
  }
  if(value < 60) {
    return `${Math.ceil(value)}s`;
  }
  const mins = Math.floor(value / 60);
  const secs = Math.floor(value % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function soundToKey(sound) {
  if(!sound || sound._ === 'notificationSoundDefault') {
    return 'default';
  }
  if(sound._ === 'notificationSoundNone') {
    return 'none';
  }
  if(sound._ === 'notificationSoundRingtone' && sound.id !== undefined && sound.id !== null) {
    return `ringtone:${String(sound.id)}`;
  }
  return 'default';
}

export function keyToSound(key) {
  if(key === 'none') {
    return {_: 'notificationSoundNone'};
  }
  if(typeof key === 'string' && key.startsWith('ringtone:')) {
    const id = key.slice('ringtone:'.length);
    if(id) {
      return {_: 'notificationSoundRingtone', id};
    }
  }
  return {_: 'notificationSoundDefault'};
}

export function mapRingtoneApiError(error, limits = getRingtoneLimits()) {
  const type = error?.type || error?.message || '';
  if(type === 'RINGTONE_DURATION_TOO_LONG') {
    return {code: 'duration_too_long', maxDuration: limits.maxDuration};
  }
  if(type === 'RINGTONE_SIZE_TOO_BIG') {
    return {code: 'size_too_big', maxSize: limits.maxSize};
  }
  if(type === 'RINGTONE_MIME_INVALID') {
    return {code: 'invalid_type'};
  }
  return {code: 'upload_failed', message: typeof type === 'string' ? type : ''};
}

export function probeAudioDurationFromFile(file) {
  if(typeof Audio === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return Promise.resolve(undefined);
  }
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const audio = new Audio();
    let settled = false;
    const finish = (duration) => {
      if(settled) return;
      settled = true;
      clearTimeout(timer);
      audio.onloadedmetadata = null;
      audio.onerror = null;
      audio.src = '';
      URL.revokeObjectURL(objectUrl);
      resolve(duration);
    };
    const timer = setTimeout(() => finish(undefined), 3000);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const d = audio.duration;
      finish(Number.isFinite(d) && d > 0 ? d : undefined);
    };
    audio.onerror = () => finish(undefined);
    audio.src = objectUrl;
  });
}

export function createRingtonesController(options) {
  const listeners = new Set();
  let disposed = false;
  let ringtones = [];
  let limits = getRingtoneLimits();
  let isLoading = false;
  let isReady = false;
  let isUploading = false;
  let deletingId = '';
  let playingId = '';
  let error;
  let activeAudio;
  let activeUnpin;

  const getSnapshot = () => ({
    ringtones: ringtones.slice(),
    limits: Object.assign({}, limits),
    isLoading,
    isReady,
    isUploading,
    deletingId,
    playingId,
    error
  });

  const emit = () => {
    if(disposed) return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const stopPreview = () => {
    if(activeAudio) {
      activeAudio.onended = null;
      activeAudio.onerror = null;
      try {
        activeAudio.pause();
        activeAudio.currentTime = 0;
      } catch(_err) {
        // Ignore pause errors on detached audio elements
      }
      activeAudio = undefined;
    }
    if(activeUnpin) {
      activeUnpin();
      activeUnpin = undefined;
    }
    if(playingId) {
      playingId = '';
      emit();
    }
  };

  const resolveMediaUrl = async(doc) => {
    if(options.downloadMediaURL) {
      return await options.downloadMediaURL(doc);
    }
    const {default: appDownloadManager} = await import('@lib/appDownloadManager');
    return await appDownloadManager.downloadMediaURL({media: doc});
  };

  return {
    getSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },
    clearError() {
      if(!error) return;
      error = undefined;
      emit();
    },
    async load(overwrite = false) {
      isLoading = true;
      error = undefined;
      emit();
      try {
        const [appConfig, result] = await Promise.all([
          options.getAppConfig ? Promise.resolve(options.getAppConfig()).catch(() => undefined) : Promise.resolve(undefined),
          options.managers.appAccountManager.getSavedRingtones(overwrite)
        ]);
        if(disposed) return;
        if(appConfig) {
          limits = getRingtoneLimits(appConfig);
        }
        if(result && result._ === 'account.savedRingtones' && Array.isArray(result.ringtones)) {
          ringtones = result.ringtones.slice();
        }
        isReady = true;
      } catch(err) {
        if(!disposed) {
          error = {code: 'load_failed', message: err?.type || err?.message || ''};
        }
      } finally {
        isLoading = false;
        emit();
      }
    },
    async uploadFile(file) {
      if(isUploading || disposed) {
        return undefined;
      }
      if(ringtones.length >= limits.maxCount) {
        error = {code: 'count_limit', maxCount: limits.maxCount};
        emit();
        return undefined;
      }
      const probe = options.probeAudioDuration || probeAudioDurationFromFile;
      const duration = await probe(file);
      if(disposed) return undefined;
      const validation = validateRingtoneFile(file, limits, duration);
      if(!validation.ok) {
        error = validation;
        emit();
        return undefined;
      }
      isUploading = true;
      error = undefined;
      emit();
      try {
        const doc = await options.managers.appAccountManager.uploadRingtone(file);
        if(disposed) return undefined;
        if(doc) {
          const docId = String(doc.id);
          ringtones = [doc, ...ringtones.filter((item) => String(item.id) !== docId)];
        }
        emit();
        return doc;
      } catch(err) {
        if(!disposed) {
          error = mapRingtoneApiError(err, limits);
          emit();
        }
        return undefined;
      } finally {
        isUploading = false;
        emit();
      }
    },
    async removeRingtone(doc) {
      if(!doc || deletingId || disposed) {
        return false;
      }
      const docId = String(doc.id);
      deletingId = docId;
      error = undefined;
      emit();
      try {
        await options.managers.appAccountManager.saveRingtone(doc, true);
        if(disposed) return false;
        if(playingId === docId) {
          stopPreview();
        }
        ringtones = ringtones.filter((item) => String(item.id) !== docId);
        return true;
      } catch(err) {
        if(!disposed) {
          error = {code: 'delete_failed', message: err?.type || err?.message || ''};
        }
        return false;
      } finally {
        deletingId = '';
        emit();
      }
    },
    async previewRingtone(doc, volume = 1) {
      if(!doc || disposed) {
        return false;
      }
      const docId = String(doc.id);
      if(playingId === docId) {
        stopPreview();
        return false;
      }
      stopPreview();
      playingId = docId;
      emit();
      try {
        const url = await resolveMediaUrl(doc);
        if(disposed || playingId !== docId || !url) {
          if(playingId === docId) {
            playingId = '';
            emit();
          }
          return false;
        }
        if(typeof url === 'string' && url.startsWith('blob:')) {
          const pin = options.pinObjectURL || (await import('@helpers/objectUrl')).pinObjectURL;
          activeUnpin = pin(url);
        }
        const createAudio = options.createAudio || ((src) => new Audio(src));
        const audio = createAudio(url);
        activeAudio = audio;
        const clampedVolume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 1));
        audio.volume = clampedVolume;
        audio.onended = () => {
          if(activeAudio === audio) {
            stopPreview();
          }
        };
        audio.onerror = () => {
          if(activeAudio === audio) {
            stopPreview();
          }
        };
        await audio.play();
        return true;
      } catch(_err) {
        stopPreview();
        return false;
      }
    },
    stopPreview,
    dispose() {
      disposed = true;
      stopPreview();
      listeners.clear();
    }
  };
}
