import deferredPromise from '@helpers/cancellablePromise';
import getFileNameForUpload from '@helpers/getFileNameForUpload';
import rootScope from '@lib/rootScope';
import { MOUNT_CLASS_TO } from '@config/debug';
import noop from '@helpers/noop';
import getDownloadMediaDetails from '@appManagers/utils/download/getDownloadMediaDetails';
import getDownloadFileNameFromOptions from '@appManagers/utils/download/getDownloadFileNameFromOptions';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import makeError from '@helpers/makeError';
import {getPlatformDownloads, getPlatformShell} from '@/ugram/platform';
import { getFileNameByLocation } from '@helpers/fileName';
import getDocumentDownloadOptions from '@appManagers/utils/docs/getDocumentDownloadOptions';
import getPhotoDownloadOptions from '@appManagers/utils/photos/getPhotoDownloadOptions';
import apiManagerProxy from '@lib/apiManagerProxy';
import { IS_MOBILE_SAFARI } from '@environment/userAgent';
import isWebFileLocation from '@appManagers/utils/webFiles/isWebFileLocation';
import { MIME_TYPE_EXTENSION_MAP } from '@environment/mimeTypeMap';
import { isObjectURL } from '@helpers/objectUrlUtils';
import downloadsRegistry from '@lib/downloadsRegistry';
export class AppDownloadManager {
    constructor() {
        this.downloads = {};
        // private downloadsToDisc: {[fileName: string]: Download} = {};
        this.progress = {};
    }
    construct(managers) {
        this.managers = managers;
        rootScope.addEventListener('download_progress', (details) => {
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
            const runCancel = async() => {
                if (await this.confirmBeforeCancelingPollUpload(fileName))
                    return;
                const error = makeError('DOWNLOAD_CANCELED');
                this.managers.apiFileManager.cancelDownload(fileName);
                deferred.reject(error);
                deferred.cancel = noop;
            };
            deferred.cancel = () => {
                runCancel();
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
    async confirmBeforeCancelingPollUpload(fileName) {
        const randomId = await this.managers.appPollsManager.getRandomIdByUploadingFileName(fileName);
        if (!randomId || !this.showPollCancelConfirmation)
            return false;
        this.showPollCancelConfirmation(randomId);
        return true;
    }
    getNewDeferredForUpload(fileName, promise) {
        const deferred = this.getNewDeferred(fileName);
        promise.then(deferred.resolve.bind(deferred), deferred.reject.bind(deferred));
        deferred.finally(() => {
            this.clearDownload(fileName);
        });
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
    getUpload(fileName) {
        let deferred = this.getDownload(fileName);
        if (deferred) {
            return deferred;
        }
        deferred = this.getNewDeferred(fileName);
        this.managers.appMessagesManager.getUploadPromise(fileName)
            .then(deferred.resolve.bind(deferred), deferred.reject.bind(deferred));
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
        if (options.location.file_reference) {
            throw new Error('download document with file_reference is not supported, use downloadMedia instead');
        }
        const fileName = getDownloadFileNameFromOptions(options);
        return this.d(fileName, () => this.managers.apiFileManager.download(options), 'blob');
    }
    downloadMedia(options, type = 'blob', promiseBefore) {
        var _a;
        const { fileName } = getDownloadMediaDetails(options);
        if (type === 'url') {
            const cached = this.getDownload(fileName, type);
            const resolvedObjectURL = cached === null || cached === void 0 ? void 0 : cached.resolvedObjectURL;
            if (isObjectURL(resolvedObjectURL) &&
                apiManagerProxy.getCacheContext(options.media, (_a = options.thumb) === null || _a === void 0 ? void 0 : _a.type).url !== resolvedObjectURL) {
                // The worker evicted this URL and already invalidated the tab mirror.
                // Do not hand a newly rendered element the fulfilled promise's revoked
                // value; let the worker recreate/re-adopt a URL from its Blob cache.
                this.clearDownload(fileName, type);
            }
        }
        const promise = this.d(fileName, () => {
            let cb;
            if (type === 'url') {
                cb = this.managers.apiFileManager.downloadMediaURL;
            }
            else if (type === 'void' /*  || type === 'disc' */) {
                cb = this.managers.apiFileManager.downloadMediaVoid;
            }
            else /* if(type === 'blob') */ {
                cb = this.managers.apiFileManager.downloadMedia;
            }
            if (promiseBefore) {
                return promiseBefore.then(() => {
                    return cb(options);
                }, () => {
                    delete options.downloadId;
                    return cb(options);
                });
            }
            return cb(options);
        }, type);
        if (type !== 'disc' && type !== 'void' && !options.thumb && options.media?._ === 'document' && options.media.file_name) {
            const trackId = `media:${fileName}`;
            downloadsRegistry.start({
                id: trackId,
                fileName,
                displayName: options.fileName || options.media.file_name,
                mimeType: options.media.mime_type,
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
            promise = this.managers.apiFileManager.upload({ file, fileName });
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
        const isDocument = media._ === 'document';
        const isWebFile = isWebFileLocation(media);
        if (!isDocument && !isWebFile && !options.thumb) {
            options.thumb = media.sizes.slice().pop();
        }
        const hasNativeSaveToDownloads = typeof getPlatformDownloads()?.saveToDownloads === 'function';
        const USE_SW = !hasNativeSaveToDownloads && !IS_MOBILE_SAFARI && !!apiManagerProxy.serviceMessagePort;
        // const USE_SW = true;
        const getOutFileName = () => {
            if (options.fileName)
                return options.fileName;
            const downloadOptions = isDocument ?
                getDocumentDownloadOptions(media) :
                getPhotoDownloadOptions(media, options.thumb);
            const docFileName = options.media.file_name;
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
        let url, pingPromise, iframe;
        if (USE_SW) {
            const id = '' + (Math.random() * 0x7FFFFFFF | 0);
            // const id = 'test';
            url = `d/${id}`;
            options.downloadId = id;
            pingPromise = apiManagerProxy.pingServiceWorkerWithIframe();
            if (!justAttach) {
                const { iframe: _iframe, onSuccess, onError } = this.createDownloadIframe(url);
                iframe = _iframe;
                // * 1. make sure that SW is alive with a ping
                // * 2. send download request and wait for a pong (downloadRequestReceived)
                // * 3. if pong is missing (something with request and can't handle it with iframe events),
                // *    fallback to regular download
                pingPromise = pingPromise.then(() => {
                    const deferred = deferredPromise();
                    const onFinish = (good) => {
                        clearTimeout(timeout);
                        apiManagerProxy.serviceMessagePort.removeEventListener('downloadRequestReceived', onDownloadRequestReceived);
                        if (good)
                            deferred.resolve();
                        else
                            deferred.reject();
                    };
                    const onDownloadRequestReceived = (downloadId) => {
                        if (downloadId === id) {
                            onFinish(true);
                        }
                    };
                    apiManagerProxy.serviceMessagePort.addEventListener('downloadRequestReceived', onDownloadRequestReceived);
                    const timeout = window.setTimeout(() => {
                        onFinish(false);
                    }, 1500);
                    onSuccess();
                    return deferred;
                }, (err) => {
                    onError();
                    throw err;
                });
            }
        }
        const promise = this.downloadMedia(options, 'disc', pingPromise);
        let trackId, displayName;
        if (!justAttach) {
            const {fileName: cacheFileName} = getDownloadMediaDetails(options);
            trackId = `disc:${cacheFileName}`;
            displayName = getOutFileName();
            downloadsRegistry.start({
                id: trackId,
                fileName: cacheFileName,
                displayName,
                mimeType: media?.mime_type || '',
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
            const outMimeType = blob?.type || media?.mime_type || '';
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
        }).catch(noop).finally(() => {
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
