/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import CdnDownload from '@appManagers/utils/download/cdnDownload';
import Modes from '@config/modes';
import deferredPromise from '@helpers/cancellablePromise';
import { randomLong } from '@helpers/random';
import CacheStorageController from '@lib/files/cacheStorage';
import { LogTypes } from '@lib/logger';
import noop from '@helpers/noop';
import readBlobAsArrayBuffer from '@helpers/blob/readBlobAsArrayBuffer';
import bytesToHex from '@helpers/bytes/bytesToHex';
import findAndSplice from '@helpers/array/findAndSplice';
import fixFirefoxSvg from '@helpers/fixFirefoxSvg';
import { AppManager } from '@appManagers/manager';
import { getEnvironment } from '@environment/utils';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import getFileNameForUpload from '@helpers/getFileNameForUpload';
import getDownloadMediaDetails from '@appManagers/utils/download/getDownloadMediaDetails';
// import networkStats from '@appManagers/networkStats';
import getDownloadFileNameFromOptions from '@appManagers/utils/download/getDownloadFileNameFromOptions';
import { MAX_FILE_SAVE_SIZE } from '@appManagers/constants';
import throttle from '@helpers/schedulers/throttle';
import makeError from '@helpers/makeError';
import readBlobAsUint8Array from '@helpers/blob/readBlobAsUint8Array';
import DownloadStorage from '@lib/files/downloadStorage';
import copy from '@helpers/object/copy';
import { EXTENSION_MIME_TYPE_MAP, MIME_TYPE_EXTENSION_MAP } from '@environment/mimeTypeMap';
import isWebFileLocation from '@appManagers/utils/webFiles/isWebFileLocation';
import appManagersManager from '@appManagers/appManagersManager';
import clamp from '@helpers/number/clamp';
import insertInDescendSortedArray from '@helpers/array/insertInDescendSortedArray';
// export interface RefreshReferenceTask extends WorkerTaskVoidTemplate {
//   type: 'refreshReference',
//   payload: ReferenceBytes,
// };
// export interface RefreshReferenceTaskResponse extends WorkerTaskVoidTemplate {
//   type: 'refreshReference',
//   payload: ReferenceBytes,
//   originalPayload: ReferenceBytes
// };
const DO_NOT_UPLOAD_FILES = false;
const PREPARE_CACHE = false;
const MAX_DOWNLOAD_FILE_PART_SIZE = 1 * 1024 * 1024;
const MAX_UPLOAD_FILE_PART_SIZE = 512 * 1024;
const MIN_PART_SIZE = 64 * 1024;
const AVG_PART_SIZE = 512 * 1024;
const TGS_MAX_DECOMPRESSED_SIZE = 8 * 1024 * 1024;
// .tgv is a gzipped SVG wallpaper pattern — a few hundred KB in practice. Without a
// cap a sender-supplied gzip bomb (deflate reaches ~1032:1) expands unbounded inside
// the crypto worker, which also carries all transport obfuscation.
const TGV_MAX_DECOMPRESSED_SIZE = 8 * 1024 * 1024;
const REGULAR_DOWNLOAD_DELTA = (9 * 512 * 1024) / MIN_PART_SIZE;
// const PREMIUM_DOWNLOAD_DELTA = REGULAR_DOWNLOAD_DELTA * 2;
const PREMIUM_DOWNLOAD_DELTA = (56 * 512 * 1024) / MIN_PART_SIZE;
const IGNORE_ERRORS = new Set([
    'DOWNLOAD_CANCELED',
    'UPLOAD_CANCELED',
    'UNKNOWN',
    'NO_NEW_CONTEXT',
    'OFFLINE'
]);
// * use together with appDocsManager `TEST_FILE_REFERENCE`
// let TEST_FILE_REFERENCE_DOC_ID: DocId = '5436366378309293244';
const mimeTypesCompressed = new Set([
    'application/zip',
    'application/x-7z-compressed',
    'application/x-rar-compressed',
    'application/gzip',
    'application/x-bzip2',
    'application/x-xz',
    'application/zstd',
    'application/pdf',
    'application/epub+zip',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/wasm',
    'application/x-protobuf',
    'application/octet-stream'
]);
function isAlreadyCompressed(mimeType) {
    return (mimeType.startsWith('image/') ||
        mimeType.startsWith('video/') ||
        mimeType.startsWith('audio/') ||
        mimeTypesCompressed.has(mimeType));
}
export class ApiFileManager extends AppManager {
    constructor() {
        super();
        this.cacheStorage = new CacheStorageController('cachedFiles');
        this.downloadStorage = new DownloadStorage();
        this.downloadPromises = {};
        this.cdnDownloads = new WeakMap();
        this.cdnRoutes = new Map();
        this.requestFilePartReferences = new Map();
        // private downloadToDiscPromises: {
        //   [fileName: string]: DownloadPromise
        // } = {};
        this.uploadPromises = {};
        this.downloadPulls = {};
        this.downloadActives = {};
        this.refreshReferencePromises = {};
        this.tempId = 0;
        this.queueId = 0;
        this.debug = Modes.debug;
        this.maxUploadParts = 4000;
        this.maxDownloadParts = 8000;
        this.uncompressTGS = (bytes, fileName) => {
            // this.log('uncompressTGS', bytes, bytes.slice().buffer);
            // slice нужен потому что в uint8array - 5053 length, в arraybuffer - 5084
            return this.cryptoWorker.invokeCrypto('gzipUncompress', bytes.slice().buffer, false, TGS_MAX_DECOMPRESSED_SIZE);
        };
        this.uncompressTGV = (bytes, fileName) => {
            // this.log('uncompressTGS', bytes, bytes.slice().buffer);
            // slice нужен потому что в uint8array - 5053 length, в arraybuffer - 5084
            const buffer = bytes.slice().buffer;
            if (getEnvironment().IS_FIREFOX) {
                return this.cryptoWorker.invokeCrypto('gzipUncompress', buffer, true, TGV_MAX_DECOMPRESSED_SIZE).then((text) => {
                    return fixFirefoxSvg(text);
                }).then((text) => {
                    const textEncoder = new TextEncoder();
                    return textEncoder.encode(text);
                });
            }
            return this.cryptoWorker.invokeCrypto('gzipUncompress', buffer, false, TGV_MAX_DECOMPRESSED_SIZE);
        };
        this.convertWebp = (bytes, fileName) => {
            const instance = MTProtoMessagePort.getInstance();
            return instance.invoke('convertWebp', { fileName, bytes });
        };
        this.convertOpus = (bytes, fileName) => {
            const instance = MTProtoMessagePort.getInstance();
            return instance.invoke('convertOpus', { fileName, bytes });
        };
        this.name = 'AFM';
        this.logTypes = LogTypes.Error | LogTypes.Log;
    }
    after() {
        setInterval(() => {
            for (const hex in this.refreshReferencePromises) {
                const deferred = this.refreshReferencePromises[hex];
                if (deferred.isFulfilled || deferred.isRejected) {
                    delete this.refreshReferencePromises[hex];
                }
            }
        }, 1800e3);
        this.rootScope.addEventListener('config', (config) => {
            this.webFileDcId = config.webfile_dc_id;
        });
        this.rootScope.addEventListener('app_config', (appConfig) => {
            this.maxUploadParts = this.rootScope.premium ? appConfig.upload_max_fileparts_premium : appConfig.upload_max_fileparts_default;
            this.maxDownloadParts = appConfig.upload_max_fileparts_premium;
        });
        if (PREPARE_CACHE) {
            const perf = performance.now();
            const storage = this.getFileStorage();
            storage.timeoutOperation(async(cache) => {
                const [requests, responses] = await Promise.all([cache.keys(), cache.matchAll()]);
                for (let i = 0, length = requests.length; i < length; ++i) {
                    const request = requests[i];
                    const response = responses[i];
                    const url = request.url;
                    const size = +response.headers.get('content-length');
                    const splitted = url.split('/').pop().split('_');
                    if (splitted[0] === 'photo' || splitted[0] === 'document') {
                        this.thumbsStorage.setCacheContextURL({ _: splitted[0], id: splitted[1] }, splitted[2], '', size);
                    }
                }
                console.log('finished cache preparing', performance.now() - perf);
            });
        }
    }
    downloadRequest({ dcId, id, cb, activeDelta, queueId = 0, priority = 0 }) {
        if (this.downloadPulls[dcId] === undefined) {
            this.downloadPulls[dcId] = [];
            this.downloadActives[dcId] = 0;
        }
        const downloadPull = this.downloadPulls[dcId];
        const promise = new Promise((resolve, reject) => {
            const element = { id, queueId, cb, deferred: { resolve, reject }, activeDelta, priority };
            insertInDescendSortedArray(downloadPull, element, 'priority', -1);
        });
        // setTimeout(() => {
        this.downloadCheck(dcId);
        // }, 0);
        return promise;
    }
    downloadCheck(dcId) {
        const downloadPull = this.downloadPulls[dcId];
        const downloadLimit = /* dcId === 'upload' ? 24 :  */ (this.rootScope.premium ? PREMIUM_DOWNLOAD_DELTA : REGULAR_DOWNLOAD_DELTA);
        // const downloadLimit = Infinity;
        if (this.downloadActives[dcId] >= downloadLimit || !(downloadPull === null || downloadPull === void 0 ? void 0 : downloadPull.length)) {
            return false;
        }
        // const data = downloadPull.shift();
        const data = downloadPull[0].priority ? downloadPull.shift() : findAndSplice(downloadPull, (d) => d.queueId === 0) || findAndSplice(downloadPull, (d) => d.queueId === this.queueId) || downloadPull.shift();
        const activeDelta = data.activeDelta || 1;
        this.downloadActives[dcId] += activeDelta;
        const promise = data.cb();
        // const networkPromise = networkStats.waitForChunk(dcId as DcId, activeDelta * MIN_PART_SIZE);
        /* Promise.race([
          promise
          // networkPromise
        ]) */ promise.then(() => {
            this.downloadActives[dcId] -= activeDelta;
            this.downloadCheck(dcId);
            // networkPromise.resolve();
        }, (error) => {
            if (!IGNORE_ERRORS.has(error === null || error === void 0 ? void 0 : error.type)) {
                this.log.error('downloadCheck error:', error);
            }
            this.downloadActives[dcId] -= activeDelta;
            this.downloadCheck(dcId);
            // networkPromise.reject(error);
        }).finally(() => {
            promise.then(data.deferred.resolve, data.deferred.reject);
        });
    }
    setQueueId(queueId) {
        // this.log.error('setQueueId', queueId);
        this.queueId = queueId;
    }
    getFileStorage() {
        return this.cacheStorage;
    }
    cancelDownload(fileName) {
        const promises = [this.downloadPromises[fileName], this.uploadPromises[fileName]].filter(Boolean);
        let canceled = false;
        for (let i = 0, length = promises.length; i < length; ++i) {
            const promise = promises[i];
            if (promise && !promise.isRejected && !promise.isFulfilled) {
                promise.cancel();
                canceled = true;
            }
        }
        return canceled;
    }
    cancelDownloadByReference(reference) {
        const set = this.requestFilePartReferences.get(reference);
        if (set) {
            for (const promise of set) {
                promise.reject(makeError('DOWNLOAD_CANCELED'));
            }
        }
    }
    requestWebFilePart({ dcId, location, offset, limit, id, queueId, checkCancel }) {
        return this.downloadRequest({
            dcId: this.webFileDcId,
            id,
            cb: async() => {
                var _a, _b, _c, _d;
                checkCancel === null || checkCancel === void 0 ? void 0 : checkCancel();
                if ('url' in location) {
                    const url = location.url;
                    if (this.isLocalWebFile(url)) {
                        return fetch(url)
                            .then((response) => response.arrayBuffer())
                            .then((arrayBuffer) => {
                            const extension = url.split('.').pop();
                            const mimeType = EXTENSION_MIME_TYPE_MAP[extension] || 'application/octet-stream';
                            const ret = {
                                _: 'upload.webFile',
                                size: arrayBuffer.byteLength,
                                mime_type: mimeType,
                                file_type: { _: 'storage.fileUnknown' },
                                mtime: 0,
                                bytes: new Uint8Array(arrayBuffer)
                            };
                            return ret;
                        });
                    }
                    else if (this.isWebAppExtFile(url)) {
                        const url_ = url.replace('web-app-ext:', '');
                        const res = await fetch(url_, {
                            method: 'GET',
                            headers: {
                                'Range': `bytes=${offset}-${offset + limit - 1}`
                            }
                        });
                        const arrayBuffer = await res.arrayBuffer();
                        const rangesHeader = res.headers.get('content-range');
                        let totalSize = parseInt((_a = rangesHeader === null || rangesHeader === void 0 ? void 0 : rangesHeader.split('/')[1]) !== null && _a !== void 0 ? _a : '0');
                        if (offset == 0) {
                            if (totalSize === 0) {
                                // try issuing a HEAD request
                                const resHead = await fetch(url_, { method: 'HEAD' }).catch(() => null);
                                if (resHead && resHead.status === 200) {
                                    totalSize = parseInt((_b = resHead.headers.get('content-length')) !== null && _b !== void 0 ? _b : '0');
                                }
                                if (totalSize === 0) {
                                    // try issuing a GET request and skip reading the body
                                    const resGet = await fetch(url_, { method: 'GET' }).catch(() => null);
                                    if (resGet && resGet.status === 200) {
                                        totalSize = parseInt((_c = resGet.headers.get('content-length')) !== null && _c !== void 0 ? _c : '0');
                                    }
                                }
                            }
                        }
                        return {
                            _: 'upload.webFile',
                            size: totalSize,
                            mime_type: (_d = res.headers.get('content-type')) !== null && _d !== void 0 ? _d : 'application/octet-stream',
                            file_type: { _: 'storage.fileUnknown' },
                            mtime: 0,
                            bytes: new Uint8Array(arrayBuffer)
                        };
                    }
                }
                return this.apiManager.invokeApi('upload.getWebFile', {
                    location,
                    offset,
                    limit
                }, {
                    dcId: this.webFileDcId,
                    fileDownload: true,
                    failIfOffline: true
                });
            },
            activeDelta: this.getDelta(limit),
            queueId
        });
    }
    requestFilePart({ dcId, location, size, offset, limit, id, queueId, checkCancel, floodMaxTimeout, priority }) {
        const cb = () => this.invokeApiWithReference({
            context: location,
            callback: () => this.readFilePart({location, offset, limit}, {dcId, size, floodMaxTimeout}, checkCancel),
            checkCancel
        });
        return this.downloadRequest({
            dcId,
            id,
            cb,
            activeDelta: this.getDelta(limit),
            queueId,
            priority
        });
    }
    async readFilePart(part, origin, checkCancel) {
        const {dcId, floodMaxTimeout} = origin;
        const {location, offset, limit} = part;
        const options = {dcId, fileDownload: true, floodMaxTimeout, failIfOffline: true};
        const direct = () => this.apiManager.invokeApi('upload.getFile', part, options);
        let download = this.cdnDownloads.get(location);
        let cdnId = download?.cdn.dcId ?? this.cdnRoutes.get(dcId);
        if(!import.meta.env.VITE_MTPROTO_HAS_WS || (cdnId && this.apiManager.cdnSession(cdnId).failed)) return direct();
        let redirect;
        if(!download) {
            redirect = await this.apiManager.invokeApi('upload.getFile', {...part, cdn_supported: true}, {...options});
            if(redirect._ !== 'upload.fileCdnRedirect') return redirect;
            cdnId = redirect.dc_id;
            this.cdnRoutes.set(dcId, cdnId);
            if(this.apiManager.cdnSession(cdnId).failed) return direct();
            download = this.cdnDownloads.get(location);
        }
        try {
            if(!download) {
                download = new CdnDownload(this, redirect, {...origin, location});
                this.cdnDownloads.set(location, download);
            }
            return await download.read(offset, limit, checkCancel);
        } catch(error) {
            checkCancel?.();
            this.cdnDownloads.delete(location);
            this.apiManager.cdnSession(cdnId).fail();
            this.log.warn('CDN read failed, requesting original file part', cdnId, error);
            return direct();
        }
    }
    getCdnFile({ fileToken, offset = 0, limit, dcId, floodMaxTimeout } = {}) {
        return this.apiManager.invokeApi('upload.getCdnFile', {
            file_token: fileToken,
            offset,
            limit
        }, {
            dcId,
            fileDownload: true,
            floodMaxTimeout
        });
    }
    getCdnFileHashes({ fileToken, offset = 0, dcId, floodMaxTimeout } = {}) {
        return this.apiManager.invokeApi('upload.getCdnFileHashes', {
            file_token: fileToken,
            offset
        }, {
            dcId,
            fileDownload: true,
            floodMaxTimeout
        });
    }
    reuploadCdnFile({ fileToken, requestToken, dcId, floodMaxTimeout } = {}) {
        return this.apiManager.invokeApi('upload.reuploadCdnFile', {
            file_token: fileToken,
            request_token: requestToken
        }, {
            dcId,
            fileDownload: true,
            floodMaxTimeout
        });
    }
    getFileHashes({ location, offset = 0, dcId, floodMaxTimeout } = {}) {
        return this.apiManager.invokeApi('upload.getFileHashes', {
            location,
            offset
        }, {
            dcId,
            fileDownload: true,
            floodMaxTimeout
        });
    }
    /* private convertBlobToBytes(blob: Blob) {
      return blob.arrayBuffer().then((buffer) => new Uint8Array(buffer));
    } */
    getDelta(bytes) {
        return bytes / MIN_PART_SIZE;
    }
    getLimitPart(size, isUpload) {
        if (!size) { // * sometimes size can be 0 (e.g. avatars, webDocuments)
            return AVG_PART_SIZE;
        }
        // return 1 * 1024 * 1024;
        let bytes = MIN_PART_SIZE;
        const maxParts = isUpload ? this.maxUploadParts : this.maxDownloadParts;
        const maxPartSize = isUpload ? MAX_UPLOAD_FILE_PART_SIZE : MAX_DOWNLOAD_FILE_PART_SIZE;
        // usually it will stick to 512Kb size if the file is too big
        while ((size / bytes) > maxParts && bytes < maxPartSize) {
            bytes *= 2;
        }
        /* if(size < 1e6 || !size) bytes = 512;
        else if(size < 3e6) bytes = 256;
        else bytes = 128; */
        return bytes;
    }
    // * will handle file deletion from the other side
    useReference(reference, promise) {
        const deferred = deferredPromise();
        promise.then(deferred.resolve.bind(deferred), deferred.reject.bind(deferred));
        let set = this.requestFilePartReferences.get(reference);
        if (!set) {
            this.requestFilePartReferences.set(reference, set = new Set());
        }
        set.add(deferred);
        const cleanup = () => {
            set.delete(deferred);
            if (!set.size) {
                this.requestFilePartReferences.delete(reference);
            }
        };
        deferred.then(cleanup, cleanup);
        return deferred;
    }
    // do not remove async, because checkCancel will throw an error
    async invokeApiWithReference({ context, callback, checkCancel }) {
        checkCancel === null || checkCancel === void 0 ? void 0 : checkCancel();
        const reference = context.file_reference;
        const invoke = async() => {
            checkCancel === null || checkCancel === void 0 ? void 0 : checkCancel(); // do not remove async, because checkCancel will throw an error
            const referenceUsedHex = reference ? bytesToHex(reference) : undefined;
            let promise = callback();
            if (reference) {
                promise = this.useReference(reference, promise);
            }
            return promise.catch(async(err) => {
                checkCancel === null || checkCancel === void 0 ? void 0 : checkCancel();
                if (err.type === 'FILE_REFERENCE_EXPIRED' || err.type === 'FILE_REFERENCE_INVALID') {
                    /**
                     * this is to test the case when reference is already refreshed by another request
                     * but this one with old reference is not finished yet,
                     * so it will try to refresh the reference again,
                     * and it can cause an error 'NO_NEW_CONTEXT',
                     * since it will try to refresh already refreshed reference
                     */
                    // if(
                    //   TEST_FILE_REFERENCE_DOC_ID &&
                    //   (context as InputFileLocation.inputDocumentFileLocation).id === TEST_FILE_REFERENCE_DOC_ID
                    // ) {
                    //   assumeType<InputFileLocation.inputDocumentFileLocation>(context);
                    //   TEST_FILE_REFERENCE_DOC_ID = undefined;
                    //   await pause(1000);
                    // }
                    return this.refreshReference(context, reference, referenceUsedHex).then(invoke);
                }
                throw err;
            });
        };
        return invoke();
    }
    refreshReference(inputFileLocation, reference, usedHex) {
        const hex = bytesToHex(reference);
        if (hex !== usedHex) { // * probably another request was already finished
            return Promise.resolve(reference);
        }
        let deferred = this.refreshReferencePromises[hex];
        if (!deferred) {
            deferred = this.refreshReferencePromises[hex] = deferredPromise();
            this.referencesStorage.refreshReference(reference).then((reference) => {
                if (hex === bytesToHex(reference)) {
                    deferred.reject(makeError('REFERENCE_IS_NOT_REFRESHED'));
                }
                deferred.resolve(reference);
            }, deferred.reject.bind(deferred));
        }
        return deferred;
    }
    isDownloading(fileName) {
        return !!this.downloadPromises[fileName];
    }
    getDownload(fileName) {
        return this.downloadPromises[fileName];
    }
    getUpload(fileName) {
        return this.uploadPromises[fileName];
    }
    getConvertMethod(mimeType) {
        let process;
        if (mimeType === 'application/x-tgwallpattern') {
            process = this.uncompressTGV;
            mimeType = 'image/svg+xml';
        }
        else if (mimeType === 'image/webp' && !getEnvironment().IS_WEBP_SUPPORTED) {
            process = this.convertWebp;
            mimeType = 'image/png';
        }
        else if (mimeType === 'application/x-tgsticker') {
            process = this.uncompressTGS;
            mimeType = 'application/json';
        }
        else if (mimeType === 'audio/ogg' && !getEnvironment().IS_OPUS_SUPPORTED) {
            process = this.convertOpus;
            mimeType = 'audio/wav';
        }
        return { mimeType, process };
    }
    isLocalWebFile(url) {
        return url === null || url === void 0 ? void 0 : url.startsWith('assets/');
    }
    isWebAppExtFile(url) {
        return url === null || url === void 0 ? void 0 : url.startsWith('web-app-ext:');
    }
    download(options) {
        if (options.media) {
            const promise = this.downloadMedia(Object.assign(Object.assign({}, options), { output: undefined }));
            return options.output === 'void' ? promise.then(noop) : promise;
        }
        if (options.output === 'void') {
            return this.download(Object.assign(Object.assign({}, options), { output: undefined })).then(noop);
        }
        var _a, _b;
        const log = this.log.bindPrefix('download');
        let size = (_a = options.size) !== null && _a !== void 0 ? _a : 0;
        const { dcId, location } = options;
        let { downloadId } = options;
        if (downloadId && !appManagersManager.getServiceMessagePort()) {
            log.error('fallback to blob', options);
            downloadId = undefined;
        }
        const originalMimeType = options.mimeType;
        const convertMethod = this.getConvertMethod(originalMimeType);
        const { process } = convertMethod;
        options.mimeType = convertMethod.mimeType || 'image/jpeg';
        const fileName = getDownloadFileNameFromOptions(options);
        const cacheFileName = downloadId ? getDownloadFileNameFromOptions(Object.assign(Object.assign({}, copy(options)), { downloadId: undefined })) : fileName;
        const cacheStorage = this.getFileStorage();
        const downloadStorage = downloadId ? this.downloadStorage : undefined;
        let deferred = downloadId ? undefined : this.downloadPromises[fileName];
        log('start', fileName, options, size);
        if (deferred) {
            return deferred;
        }
        // if(deferred) {
        //   if(size) {
        //     return deferred.then(async(blob) => {
        //       if(blob instanceof Blob && blob.size < size) {
        //         log('downloadFile need to deleteFile, wrong size:', blob.size, size);
        //         try {
        //           await this.delete(fileName);
        //         } finally {
        //           return this.download(options);
        //         }
        //       } else {
        //         return blob;
        //       }
        //     });
        //   } else {
        //     return deferred;
        //   }
        // }
        const errorHandler = (item, error) => {
            if (item === null || item === void 0 ? void 0 : item.error) {
                return;
            }
            for (const p of prepared) {
                if (item && item !== p) {
                    continue;
                }
                p.error = error;
                p.deferred.reject(error);
            }
        };
        const isWebFile = isWebFileLocation(location);
        const isLocalWebFile = isWebFile && this.isLocalWebFile(location.url);
        const isWebAppExtFile = isWebFile && this.isWebAppExtFile(location.url);
        const id = this.tempId++;
        const limitPart = isLocalWebFile ?
            size :
            options.limitPart || this.getLimitPart(size, false);
        let getFile = cacheStorage.getFile.bind(cacheStorage);
        let cachePrepared, downloadPrepared;
        const prepared = [];
        const possibleSize = size || limitPart;
        const getErrorsCount = () => prepared.reduce((acc, item) => acc + +!!item.error, 0);
        const attach = (item, fileName) => {
            const { deferred } = item;
            const _errorHandler = errorHandler.bind(null, item);
            deferred.cancel = () => deferred.reject(makeError('DOWNLOAD_CANCELED'));
            deferred.catch((error) => {
                var _a, _b;
                _errorHandler(error);
                (_b = (_a = item.writer) === null || _a === void 0 ? void 0 : _a.truncate) === null || _b === void 0 ? void 0 : _b.call(_a);
            }).finally(() => {
                if (this.downloadPromises[fileName] === deferred) {
                    delete this.downloadPromises[fileName];
                }
                delete item.writer;
                // indexOfAndSplice(prepared, item);
            });
            this.downloadPromises[fileName] = deferred;
            prepared.push(item);
        };
        if (cacheStorage && (!downloadStorage || possibleSize <= MAX_FILE_SAVE_SIZE)) {
            cachePrepared = cacheStorage.prepareWriting(cacheFileName, possibleSize, options.mimeType);
            attach(cachePrepared, cacheFileName);
        }
        if (downloadStorage) {
            let downloadFileName = options.fileName; // it's doc file_name
            if (!downloadFileName) {
                downloadFileName = cacheFileName;
                const ext = MIME_TYPE_EXTENSION_MAP[options.mimeType];
                if (ext) {
                    downloadFileName += '.' + ext;
                }
            }
            downloadPrepared = downloadStorage.prepareWriting({
                fileName: downloadFileName,
                downloadId,
                size: possibleSize,
                mimeType: options.mimeType
            });
            attach(downloadPrepared, fileName);
            if (cachePrepared) { // cancel cache too
                downloadPrepared.deferred.catch((err) => cachePrepared.deferred.reject(err));
            }
            // this.downloadToDiscPromises[cacheFileName] = deferred;
            // deferred.catch(noop).finally(() => {
            //   if(this.downloadToDiscPromises[cacheFileName] === deferred) {
            //     delete this.downloadToDiscPromises[cacheFileName];
            //   }
            // });
        }
        deferred = (_b = downloadPrepared === null || downloadPrepared === void 0 ? void 0 : downloadPrepared.deferred) !== null && _b !== void 0 ? _b : cachePrepared.deferred;
        if (downloadStorage && process) { // then have to load file again
            getFile = downloadStorage.getFile.bind(downloadStorage);
        }
        getFile(cacheFileName).then(async(blob) => {
            checkCancel();
            if(!blob || blob.size === 0) {
                if(!options.onlyCache) {
                    await this.delete(cacheFileName).catch(noop);
                    checkCancel();
                }
                throw makeError('NO_ENTRY_FOUND');
            }
            if (downloadPrepared) {
                const writer = downloadPrepared.writer = downloadPrepared.getWriter();
                checkCancel();
                const arr = await readBlobAsUint8Array(blob);
                checkCancel();
                await writer.write(arr);
                checkCancel();
                downloadPrepared.deferred.resolve(await writer.finalize());
            }
            if (cachePrepared) {
                cachePrepared.deferred.resolve(blob);
            }
        }).catch(async(err) => {
            if(options.onlyCache) {
                errorHandler(null, err);
                return;
            }
            if(!isLocalWebFile && this.apiManager?.isOffline?.()) {
                const offlineError = makeError('OFFLINE');
                offlineError.handled = true;
                errorHandler(null, offlineError);
                return;
            }
            prepared.forEach((p) => {
                p.writer = p.getWriter();
            });
            const maxRequests = Infinity;
            const requestPart = (isWebFile ? this.requestWebFilePart : this.requestFilePart).bind(this);
            if (isWebFile && this.webFileDcId === undefined && !isLocalWebFile && !isWebAppExtFile) {
                await this.apiManager.getConfig();
                checkCancel();
            }
            const progress = { done: 0, offset: 0, total: size, fileName };
            const dispatchProgress = () => {
                try {
                    checkCancel();
                    progress.done = done;
                    this.rootScope.dispatchEvent('download_progress', progress);
                }
                catch (err) { }
            };
            const throttledDispatchProgress = throttle(dispatchProgress, 50, true);
            let done = 0;
            let _writePromise = Promise.resolve(), _offset = 0;
            const superpuper = async() => {
                if (_offset && _offset > size) {
                    return;
                }
                const writeDeferred = deferredPromise();
                const writePromise = _writePromise;
                const offset = _offset;
                _writePromise = writeDeferred;
                _offset += limitPart;
                try {
                    checkCancel();
                    const requestPerf = performance.now();
                    const result = await requestPart({
                        dcId,
                        location,
                        size,
                        offset,
                        limit: limitPart,
                        id,
                        queueId: options.queueId,
                        checkCancel
                    });
                    checkCancel();
                    const requestTime = performance.now() - requestPerf;
                    const bytes = result.bytes;
                    const byteLength = bytes.byteLength;
                    log('requestPart result', fileName, result);
                    if (size === 0 && result._ === 'upload.webFile' && result.size > 0) {
                        size = result.size;
                    }
                    const isFinal = (offset + limitPart) >= size || !byteLength;
                    if (byteLength) {
                        done += byteLength;
                        if (isFinal) {
                            dispatchProgress();
                        }
                        else {
                            superpuper();
                            throttledDispatchProgress();
                        }
                        const writeQueuePerf = performance.now();
                        await writePromise;
                        checkCancel();
                        const writeQueueTime = performance.now() - writeQueuePerf;
                        const perf = performance.now();
                        await Promise.all(prepared.map(({ writer }) => writer === null || writer === void 0 ? void 0 : writer.write(bytes, offset)));
                        checkCancel();
                        downloadId && log('write time', performance.now() - perf, 'request time', requestTime, 'queue time', writeQueueTime);
                    }
                    if (isFinal) {
                        if (!size || done < size) {
                            prepared.forEach(({ writer }) => { var _a; return (_a = writer === null || writer === void 0 ? void 0 : writer.trim) === null || _a === void 0 ? void 0 : _a.call(writer, done); });
                        }
                    }
                    if (isFinal && process) {
                        const promises = prepared
                            .filter(({ writer }) => (writer === null || writer === void 0 ? void 0 : writer.getParts) && writer.replaceParts)
                            .map(async({ writer }) => {
                            const bytes = writer.getParts();
                            const processedResult = await process(bytes, cacheFileName);
                            writer.replaceParts(processedResult);
                        });
                        await Promise.all(promises);
                        checkCancel();
                    }
                    writeDeferred.resolve();
                    if (isFinal) {
                        const saveToStorage = done <= MAX_FILE_SAVE_SIZE;
                        prepared.forEach((item) => {
                            const { deferred, writer } = item;
                            if (deferred.isFulfilled || deferred.isRejected || !writer) {
                                return;
                            }
                            const result = writer.finalize(saveToStorage);
                            deferred.resolve(result);
                        });
                    }
                }
                catch (err) {
                    errorHandler(null, err);
                    writeDeferred.resolve();
                }
            };
            for (let i = 0, length = clamp(size / limitPart, 1, maxRequests); i < length; ++i) {
                superpuper();
            }
        }).catch(noop);
        const checkCancel = () => {
            if (getErrorsCount() === prepared.length) {
                throw prepared[0].error;
            }
        };
        return deferred;
    }
    downloadMedia(options) {
        let { media, thumb } = options;
        const isPhoto = media._ === 'photo';
        if (isPhoto && !thumb) {
            return Promise.reject('preloadPhoto photoEmpty!');
        }
        // get original instance with correct file_reference instead of using copies
        const isDocument = media._ === 'document';
        // const isWebDocument = media._ === 'webDocument';
        if (isDocument)
            media = this.appDocsManager.getDoc(media.id);
        else if (isPhoto)
            media = this.appPhotosManager.getPhoto(media.id);
        options.media = media || options.media;
        const { fileName, downloadOptions } = getDownloadMediaDetails(options);
        let promise = this.getDownload(fileName);
        if (!promise) {
            promise = this.download(downloadOptions);
            if (isDocument && !thumb) {
                this.rootScope.dispatchEvent('document_downloading', media.id);
                promise.then(() => {
                    this.rootScope.dispatchEvent('document_downloaded', media.id);
                }).catch(noop);
            }
        }
        return promise;
    }
    downloadMediaURL(options) {
        const {media, thumb, forceReload, dropDiskCache} = options;
        const thumbType = thumb === null || thumb === void 0 ? void 0 : thumb.type;
        if(forceReload) {
            this.thumbsStorage.invalidateMediaCacheContext(media, thumbType);
        }
        const cacheContext = this.thumbsStorage.getCacheContext(media, thumbType);
        if(!forceReload && (thumb ? (cacheContext.downloaded >= ('size' in thumb ? thumb.size : 0)) : true) && cacheContext.url) {
            return Promise.resolve(cacheContext.url);
        }
        const prepare = dropDiskCache ?
            this.delete(getDownloadMediaDetails(options).fileName).catch(noop) :
            Promise.resolve();
        return prepare.then(() => this.downloadMedia(options)).then((blob) => {
            let cacheContext = this.thumbsStorage.getCacheContext(media, thumbType);
            if(!cacheContext.downloaded || !cacheContext.url || cacheContext.downloaded < blob.size) {
                cacheContext = this.thumbsStorage.setCacheContextBlob(media, cacheContext.type, blob, blob.size);
            }
            return cacheContext.url;
        });
    }
    async invalidateMediaURL(options) {
        const {media, thumb, expectedUrl, dropDiskCache} = options || {};
        if(!media) {
            return;
        }
        const thumbType = thumb === null || thumb === void 0 ? void 0 : thumb.type;
        this.thumbsStorage.invalidateMediaCacheContext(media, thumbType, expectedUrl);
        if(dropDiskCache) {
            try {
                const {fileName} = getDownloadMediaDetails(options);
                if(fileName) {
                    await this.delete(fileName).catch(noop);
                }
            } catch(_error) {
                // Ignore invalid media options when purging disk cache
            }
        }
    }
    delete(fileName) {
        delete this.downloadPromises[fileName];
        return this.getFileStorage().delete(fileName);
    }
    upload({ file, fileName }) {
        fileName || (fileName = getFileNameForUpload(file));
        const fileSize = file.size;
        const isBigFile = fileSize >= 10485760;
        const partSize = this.getLimitPart(fileSize, true);
        const activeDelta = this.getDelta(partSize);
        const totalParts = DO_NOT_UPLOAD_FILES ? 0 : Math.ceil(fileSize / partSize);
        const fileId = randomLong();
        const resultInputFile = {
            _: isBigFile ? 'inputFileBig' : 'inputFile',
            id: fileId,
            parts: totalParts,
            name: fileName,
            md5_checksum: ''
        };
        const deferred = deferredPromise();
        if (totalParts > this.maxUploadParts) {
            deferred.reject(makeError('FILE_TOO_BIG'));
            return deferred;
        }
        let canceled = false, resolved = false;
        let errorHandler = (error) => {
            if ((error === null || error === void 0 ? void 0 : error.type) !== 'UPLOAD_CANCELED') {
                this.log.error('up error', error);
            }
            deferred.reject(error);
            canceled = true;
            errorHandler = noop;
        };
        const method = isBigFile ? 'upload.saveBigFilePart' : 'upload.saveFilePart';
        const id = this.tempId++;
        const self = this;
        function* generator() {
            let _part = 0, doneParts = 0;
            for (let offset = 0; offset < fileSize; offset += partSize) {
                const part = _part++; // 0, 1
                yield self.downloadRequest({
                    dcId: 'upload',
                    id,
                    cb: async() => {
                        checkCancel();
                        const blob = file.slice(offset, offset + partSize);
                        const buffer = await readBlobAsArrayBuffer(blob);
                        checkCancel();
                        self.debug && self.log('Upload file part, isBig:', isBigFile, part, buffer.byteLength, new Uint8Array(buffer).length, new Uint8Array(buffer).slice().length);
                        return self.apiManager.invokeApi(method, {
                            file_id: fileId,
                            file_part: part,
                            file_total_parts: totalParts,
                            bytes: buffer
                        }, {
                            fileUpload: true,
                            gzipCompress: isAlreadyCompressed(file.type) ? undefined : true
                        }).then(() => {
                            if (canceled) {
                                return;
                            }
                            ++doneParts;
                            const progress = { done: Math.min(doneParts * partSize, fileSize), offset, total: fileSize, fileName };
                            deferred.notify(progress);
                            if (doneParts >= totalParts) {
                                deferred.resolve(resultInputFile);
                                resolved = true;
                            }
                        }, errorHandler);
                    },
                    activeDelta
                }).catch(errorHandler);
            }
        }
        const checkCancel = () => {
            if (canceled) {
                throw makeError('UPLOAD_CANCELED');
            }
        };
        deferred.cancel = () => {
            if (!canceled && !resolved) {
                canceled = true;
                errorHandler(makeError('UPLOAD_CANCELED'));
            }
        };
        deferred.notify = (progress) => {
            deferred.notifyAll(progress);
            deferred.progress = progress;
            this.rootScope.dispatchEvent('download_progress', progress);
        };
        const cleanup = () => {
            if (this.uploadPromises[fileName] === deferred) {
                delete this.uploadPromises[fileName];
            }
        };
        deferred.then(cleanup, cleanup);
        this.uploadPromises[fileName] = deferred;
        const it = generator();
        const process = () => {
            if (canceled)
                return;
            const r = it.next();
            if (r.done || canceled)
                return;
            r.value.then(process);
        };
        const maxRequests = Infinity;
        for (let i = 0, length = Math.min(maxRequests, totalParts); i < length; ++i) {
            process();
        }
        return deferred;
    }
}
