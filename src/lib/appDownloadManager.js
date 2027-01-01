import {canAutoSave, saveIncomingMedia} from '@/ui/messages/autoSave';
import deferredPromise from '@helpers/cancellablePromise';
import getFileNameForUpload from '@helpers/getFileNameForUpload';
import { MOUNT_CLASS_TO } from '@config/debug';
import noop from '@helpers/noop';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import makeError from '@helpers/makeError';
import {getPlatformDownloads, getPlatformShell} from '@/ugram/platform';
import { getFileNameByLocation } from '@backend/fileName';
import { IS_MOBILE_SAFARI } from '@environment/userAgent';
import { MIME_TYPE_EXTENSION_MAP } from '@environment/mimeTypeMap';
import { isObjectURL } from '@helpers/objectUrlUtils';
import downloadsRegistry from '@lib/downloadsRegistry';
import backend, {BACKEND_EVENTS} from '@backend';
import host from '@/host';
export class AppDownloadManager {
    constructor() {
        this.downloads = {};
        // private downloadsToDisc: {[fileName: string]: Download} = {};
        this.progress = {};
    }
    construct() {
        if(canAutoSave()) {
            backend.events.on(BACKEND_EVENTS.HISTORY_MULTIAPPEND, (message) => saveIncomingMedia(this, message));
        }
        backend.events.on(BACKEND_EVENTS.DOWNLOAD_PROGRESS, (details) => {
            // const callbacks = this.progressCallbacks[details.fileName];
            // if(callbacks) {
            //   callbacks.forEach((callback) => callback(details));
            // }
            var _a;
            const download = this.downloads[details.fileName];
            if ((_a = download === null || download === void 0 ? void 0 : download.main) === null || _a === void 0 ? void 0 : _a.notifyAll) {
                this.progress[details.fileName] = details;
                download.main.notifyAll(details);
            }
            downloadsRegistry.updateProgress(details.fileName, details);
        });
    }
    getNewDeferred(fileName, type) {
        const deferred = deferredPromise();
        let download = this.downloads[fileName];
        if (!download) {
            download = this.downloads[fileName] = {
                main: deferred
            };
            const isUpload = type === undefined;
            deferred.cancel = () => {
                const controlled = backend.supports('files.downloadControl');
                if(controlled) backend.files.cancelDownload(fileName);
                if(isUpload || !controlled) deferred.reject(makeError('DOWNLOAD_CANCELED'));
            };
            deferred.catch(() => {
                this.clearDownload(fileName, type);
            }).finally(() => {
                delete this.progress[fileName];
                // delete this.progressCallbacks[fileName];
            });
        }
        else {
            const main = download.main;
            ['cancel', 'addNotifyListener', 'notify', 'notifyAll'].forEach((key) => {
                if (!main[key]) {
                    return;
                }
                // @ts-ignore
                deferred[key] = main[key].bind(main);
            });
        }
        const haveToClear = type === 'disc';
        if (haveToClear) {
            deferred.catch(noop).finally(() => {
                this.clearDownload(fileName, type);
            });
        }
        return download[type] = deferred;
    }
    getNewDeferredForUpload(fileName, promise) {
        const deferred = this.getNewDeferred(fileName);
        promise.then(deferred.resolve.bind(deferred), deferred.reject.bind(deferred));
        const cleanup = () => {
            this.clearDownload(fileName);
        };
        deferred.then(cleanup, cleanup);
        return deferred;
    }
    clearDownload(fileName, type) {
        const downloads = this.downloads[fileName];
        if (!downloads) {
            return;
        }
        delete downloads[type];
        const length = Object.keys(downloads).length;
        if (!length || (downloads.main && length === 1)) {
            delete this.downloads[fileName];
        }
    }
    getUpload({peerId, messageId, uploadId, scheduled, pollPendingId}) {
        const existing = this.getDownload(uploadId);
        if(existing) return existing;
        const deferred = this.getNewDeferred(uploadId);
        if(pollPendingId) deferred.cancel = () => this.showPollCancelConfirmation(pollPendingId);
        const finish = ({error}) => error ? deferred.reject(makeError(error)) : deferred.resolve();
        const unsubscribe = backend.events.on(BACKEND_EVENTS.MESSAGE_UPLOAD_FINISHED, (event) => {
            if(event.peerId === peerId && event.messageId === messageId && event.uploadId === uploadId) finish(event);
        });
        const cleanup = () => {
            unsubscribe();
            this.clearDownload(uploadId);
        };
        deferred.then(cleanup, cleanup);
        backend.messages.getUploadState({peerId, messageId, uploadId, scheduled}).then((state) => {
            if(!state.pending) finish(state);
            else if(state.progress && !deferred.lastNotify) deferred.notifyAll?.(state.progress);
        }, (error) => deferred.reject(error));
        return deferred;
    }
    /* public fakeDownload(fileName: string, value: Blob | string) {
      const deferred = this.getNewDeferred<Blob>(fileName);
      if(typeof(value) === 'string') {
        fetch(value)
        .then((response) => response.blob())
        .then((blob) => deferred.resolve(blob));
      } else {
        deferred.resolve(value);
      }
  
      return deferred;
    } */
    d(fileName, getPromise, type) {
        let deferred = this.getDownload(fileName, type);
        if (deferred)
            return deferred;
        deferred = this.getNewDeferred(fileName, type);
        getPromise().then(deferred.resolve.bind(deferred), deferred.reject.bind(deferred));
        if(type === 'url') {
            const urlDeferred = deferred;
            urlDeferred.then((url) => {
                if(!url) {
                    this.clearDownload(fileName, type);
                    return;
                }
                urlDeferred.resolvedObjectURL = url;
            }, noop);
        }
        return deferred;
    }
    download(options) {
        if (backend.model.media.hasFileReference(options.location)) {
            throw new Error('download document with file_reference is not supported, use downloadMedia instead');
        }
        const fileName = getFileNameByLocation(options.location, options);
        return this.d(fileName, () => backend.files.download(options), 'blob');
    }
    downloadMedia(options, type = 'blob', promiseBefore) {
        var _a;
        const { fileName } = backend.model.media.downloadDetails(options);
        if (type === 'url') {
            const cached = this.getDownload(fileName, type);
            const resolvedObjectURL = cached === null || cached === void 0 ? void 0 : cached.resolvedObjectURL;
            if (isObjectURL(resolvedObjectURL) &&
                host.caches.peekThumbContext(options.media, (_a = options.thumb) === null || _a === void 0 ? void 0 : _a.type).url !== resolvedObjectURL) {
                // The worker evicted this URL and already invalidated the tab mirror.
                // Do not hand a newly rendered element the fulfilled promise's revoked
                // value; let the worker recreate/re-adopt a URL from its Blob cache.
                this.clearDownload(fileName, type);
            }
        }
        const promise = this.d(fileName, () => {
            let call;
            if (type === 'url') {
                call = () => backend.files.getMediaUrl(options);
            }
            else if (type === 'void' /*  || type === 'disc' */) {
                call = () => backend.files.download(Object.assign(Object.assign({}, options), { output: 'void' }));
            }
            else /* if(type === 'blob') */ {
                call = () => backend.files.download(options);
            }
            if (promiseBefore) {
                return promiseBefore.then(() => {
                    return call();
                }, () => {
                    delete options.downloadId;
                    return call();
                });
            }
            return call();
        }, type);
        const docName = backend.model.media.isDocument(options.media) ? backend.model.media.documentName(options.media) : undefined;
        if (type !== 'disc' && type !== 'void' && !options.thumb && docName) {
            const trackId = `media:${fileName}`;
            downloadsRegistry.start({
                id: trackId,
                fileName,
                displayName: options.fileName || docName,
                mimeType: backend.model.media.mimeType(options.media),
                type,
                size: options.media.size || 0,
                peerId: options.peerId,
                mid: options.mid,
                cancel: () => promise.cancel?.(),
                retry: () => this.downloadMedia(Object.assign({}, options), type)
            });
            promise.then(
                (result) => downloadsRegistry.complete(trackId, {size: result?.size || options.media?.size || 0}),
                (error) => downloadsRegistry.fail(trackId, error)
            );
        }
        return promise;
    }
    downloadMediaURL(options) {
        return this.downloadMedia(options, 'url');
    }
    downloadMediaVoid(options) {
        return this.downloadMedia(options, 'void');
    }
    upload(file, fileName, promise) {
        if (!fileName) {
            fileName = getFileNameForUpload(file);
        }
        if (!promise) {
            promise = backend.files.upload({ file, fileName });
        }
        const deferred = this.getNewDeferredForUpload(fileName, promise);
        return deferred;
    }
    getDownload(fileName, type) {
        const d = this.downloads[fileName];
        return d && d[type];
    }
    // public addProgressCallback(fileName: string, callback: ProgressCallback) {
    //   const progress = this.progress[fileName];
    //   (this.progressCallbacks[fileName] ?? (this.progressCallbacks[fileName] = [])).push(callback);
    //   if(progress) {
    //     callback(progress);
    //   }
    // }
    downloadToDisc(options, justAttach) {
        const media = options.media;
        const isDocument = backend.model.media.isDocument(media);
        const isWebFile = backend.model.media.isWebFileLocation(media);
        if (!isDocument && !isWebFile && !options.thumb) {
            options.thumb = media.sizes.slice().pop();
        }
        const hasNativeSaveToDownloads = typeof getPlatformDownloads()?.saveToDownloads === 'function';
        const USE_SW = !hasNativeSaveToDownloads && !IS_MOBILE_SAFARI && host.workers.peekHasServiceWorkerDownloads();
        // const USE_SW = true;
        const getOutFileName = () => {
            if (options.fileName)
                return options.fileName;
            const downloadOptions = isDocument ?
                backend.model.media.documentDownloadOptions(media) :
                backend.model.media.photoDownloadOptions(media, options.thumb);
            const docFileName = isDocument ? backend.model.media.documentName(options.media) : undefined;
            if (docFileName)
                return docFileName;
            let name = getFileNameByLocation(downloadOptions.location);
            const ext = MIME_TYPE_EXTENSION_MAP[downloadOptions.mimeType];
            if (ext)
                name += '.' + ext;
            return name;
        };
        // const {fileName: cacheFileName} = getDownloadMediaDetails(options);
        // if(justAttach) {
        //   const promise = this.downloadsToDisc[cacheFileName];
        //   if(promise) {
        //     return promise;
        //   }
        // }
        // const {downloadOptions, fileName} = getDownloadMediaDetails(options);
        // if(downloadOptions.size && downloadOptions.size > MAX_FILE_SAVE_SIZE) {
        let url, pingPromise, iframe, unsubscribeRegistered;
        if (USE_SW) {
            const id = '' + (Math.random() * 0x7FFFFFFF | 0);
            url = `d/${id}`;
            options.downloadId = id;
            pingPromise = host.workers.pingServiceWorker();
            if (!justAttach) {
                const { iframe: _iframe, onSuccess, onError } = this.createDownloadIframe(url);
                iframe = _iframe;
                unsubscribeRegistered = host.workers.onDownloadRegistered((downloadId) => {
                    if (downloadId === id) {
                        unsubscribeRegistered?.();
                        unsubscribeRegistered = undefined;
                        onSuccess();
                    }
                });
                pingPromise = pingPromise.catch((err) => {
                    unsubscribeRegistered?.();
                    unsubscribeRegistered = undefined;
                    onError();
                    throw err;
                });
            }
        }
        const promise = this.downloadMedia(options, 'disc', pingPromise);
        const mediaMimeType = (isDocument || isWebFile) ? backend.model.media.mimeType(media) : undefined;
        let trackId, displayName;
        if (!justAttach) {
            const {fileName: cacheFileName} = backend.model.media.downloadDetails(options);
            trackId = `disc:${cacheFileName}`;
            displayName = getOutFileName();
            downloadsRegistry.start({
                id: trackId,
                fileName: cacheFileName,
                displayName,
                mimeType: mediaMimeType || '',
                type: 'disc',
                size: media?.size || 0,
                peerId: options.peerId,
                mid: options.mid,
                cancel: () => promise.cancel?.(),
                retry: () => this.downloadToDisc(Object.assign({}, options), justAttach)
            });
            promise.catch((error) => downloadsRegistry.fail(trackId, error));
        }
        // this.downloadsToDisc[cacheFileName] = promise;
        if (justAttach) {
            return promise;
        }
        let element, hadProgress = false;
        const onProgress = () => {
            if (hadProgress) {
                return;
            }
            hadProgress = true;
            element = iframe;
            indexOfAndSplice(promise.listeners, onProgress);
        };
        promise.addNotifyListener(onProgress);
        promise.then(async(blob) => {
            if (!blob) {
                if (trackId) {
                    downloadsRegistry.complete(trackId, {size: media?.size || 0, displayName});
                }
                return;
            }
            const outFileName = displayName || getOutFileName();
            const outMimeType = blob?.type || mediaMimeType || '';
            const fileKey = options.fileKey || (media?.id ? `${isDocument ? 'doc' : 'media'}_${media.id}` : outFileName);
            const platformDownloads = getPlatformDownloads();
            const saved = await getPlatformShell().saveFile?.({
                blob,
                fileName: outFileName,
                mimeType: outMimeType,
                fileKey,
                exportPublic: options.exportPublic !== undefined ? Boolean(options.exportPublic) : !options.openAfterSave,
                ...(options.peerId !== undefined ? {peerId: options.peerId} : {}),
                ...(options.mid !== undefined ? {mid: options.mid} : {})
            });
            if (options.openAfterSave && saved?.ok !== false && typeof platformDownloads?.openFile === 'function') {
                void platformDownloads.openFile(saved?.filePath || saved?.fileKey || fileKey, outMimeType);
            }
            if (trackId) {
                downloadsRegistry.complete(trackId, {
                    size: blob?.size || media?.size || 0,
                    displayName: outFileName,
                    ...(saved?.filePath ? {filePath: saved.filePath} : {})
                });
            }
        }).catch(() => {
            unsubscribeRegistered?.();
            unsubscribeRegistered = undefined;
        }).finally(() => {
            if (!hadProgress) {
                onProgress();
            }
            setTimeout(() => {
                element === null || element === void 0 ? void 0 : element.remove();
            }, 1000);
            // if(this.downloadsToDisc[cacheFileName] === promise) {
            //   delete this.downloadsToDisc[cacheFileName];
            // }
        });
        return promise;
    }
    createDownloadIframe(url) {
        const iframe = document.createElement('iframe');
        iframe.hidden = true;
        return {
            iframe,
            onSuccess: () => {
                // const removeListeners = () => {
                //   iframe.removeEventListener('load', onLoad);
                //   iframe.removeEventListener('error', onError);
                //   console.error('event', window.event);
                // };
                // const onLoad = () => {
                //   removeListeners();
                // };
                // const onError = () => {
                //   removeListeners();
                // };
                // iframe.addEventListener('load', onLoad);
                // iframe.addEventListener('error', onError);
                iframe.src = url;
                document.body.append(iframe);
            },
            onError: () => {
                console.error('falling back to normal download');
            }
        };
    }
}
const appDownloadManager = new AppDownloadManager();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.appDownloadManager = appDownloadManager);
export default appDownloadManager;
