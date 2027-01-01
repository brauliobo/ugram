/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import { formatFilenameTimestamp } from '@helpers/date/systemDateTime';
import isObject from '@helpers/object/isObject';
import safeReplaceArrayInObject from '@helpers/object/safeReplaceArrayInObject';
import { AppManager } from '@appManagers/manager';
import assumeType from '@helpers/assumeType';
import { getEnvironment } from '@environment/utils';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import getDocumentInputFileLocation from '@appManagers/utils/docs/getDocumentInputFileLocation';
import getDocumentURL from '@appManagers/utils/docs/getDocumentURL';
import makeError from '@helpers/makeError';
import { EXTENSION_MIME_TYPE_MAP } from '@environment/mimeTypeMap';
import { THUMB_TYPE_FULL } from '@appManagers/constants';
import tsNow from '@helpers/tsNow';
import appManagersManager from '@appManagers/appManagersManager';
import tryPatchMp4 from '@helpers/fixChromiumMp4';
import StickerType from '@config/stickerType';
import { makeObjectUrlOwner } from '@helpers/objectUrlUtils';
import SharedObjectUrlCache from '@lib/mainWorker/sharedObjectUrlCache';
let uploadWallPaperTempId = 0;
const FIXED_CHROMIUM_MP4_CACHE_LIMIT = 2;
const FIXED_CHROMIUM_MP4_CACHE_BYTES_LIMIT = 32 * 1024 * 1024;
// let TEST_FILE_REFERENCE = '5436366378309293244', TEST_FILE_REFERENCE_TIMES = 3;
export class AppDocsManager extends AppManager {
    constructor() {
        super(...arguments);
        this.onServiceWorkerFail = () => {
            for (const id in this.docs) {
                const doc = this.docs[id];
                if (doc.supportsStreaming) {
                    delete doc.supportsStreaming;
                    this.thumbsStorage.deleteCacheContext(doc);
                }
            }
        };
    }
    after() {
        this.docs = {};
        this.uploadingWallPapers = {};
        this.fixingChromiumMp4 = new Map();
        this.fixingChromiumMp4ObjectURLCache = new SharedObjectUrlCache({
            getOwner: (src) => makeObjectUrlOwner('fixed-mp4', this.getAccountNumber(), src),
            maxBytes: FIXED_CHROMIUM_MP4_CACHE_BYTES_LIMIT,
            maxURLs: FIXED_CHROMIUM_MP4_CACHE_LIMIT,
            onEvict: (src, url) => {
                var _a;
                if (((_a = this.fixingChromiumMp4.get(src)) === null || _a === void 0 ? void 0 : _a.url) === url) {
                    this.fixingChromiumMp4.delete(src);
                }
            }
        });
        this.requestingDocParts = {};
        this.altDocsByMainMediaDocument = {};
        MTProtoMessagePort.getInstance().addEventListener('serviceWorkerOnline', (online) => {
            if (!online) {
                this.onServiceWorkerFail();
            }
        });
    }
    saveDoc(doc, context, altDocuments) {
        if (!doc || doc._ === 'documentEmpty') {
            return;
        }
        // * force it to be string everywhere, at least for HLS streaming
        doc.id = doc.id.toString();
        // if(doc.id === TEST_FILE_REFERENCE) {
        //   console.warn('Testing FILE_REFERENCE_EXPIRED', new Error().stack);
        //   // const bytes = [1, 0, 0, 94, 36, 105, 111, 78, 62, 44, 236, 195, 129, 108, 129, 3, 9, 0, 208, 161, 139, 179, 15, 94, 167];
        //   const bytes = [1, 0, 0, 94, 36, 105, 111, 78, 62, 44, 236, 195, 129, 108, 129, 3, 9, 0, 208, 161, 139, 179, 15, 94, 166];
        //   doc.file_reference = bytes;
        //   if(!--TEST_FILE_REFERENCE_TIMES) {
        //     TEST_FILE_REFERENCE = '';
        //   }
        // }
        if (altDocuments) {
            const saved = altDocuments.map((altDoc) => this.saveDoc(altDoc, context)).filter(Boolean);
            this.altDocsByMainMediaDocument[doc.id] = saved;
            altDocuments.splice(0, altDocuments.length, ...saved);
        }
        const oldDoc = this.docs[doc.id];
        if (doc.file_reference) { // * because we can have a new object w/o the file_reference while sending
            safeReplaceArrayInObject('file_reference', oldDoc, doc);
            this.referencesStorage.saveContext(doc.file_reference, context);
        }
        // console.log('saveDoc', apiDoc, this.docs[apiDoc.id]);
        // if(oldDoc) {
        //   //if(doc._ !== 'documentEmpty' && doc._ === d._) {
        //     if(doc.thumbs) {
        //       if(!oldDoc.thumbs) oldDoc.thumbs = doc.thumbs;
        //       /* else if(apiDoc.thumbs[0].bytes && !d.thumbs[0].bytes) {
        //         d.thumbs.unshift(apiDoc.thumbs[0]);
        //       } else if(d.thumbs[0].url) { // fix for converted thumb in safari
        //         apiDoc.thumbs[0] = d.thumbs[0];
        //       } */
        //     }
        //   //}
        //   return oldDoc;
        //   //return Object.assign(d, apiDoc, context);
        //   //return context ? Object.assign(d, context) : d;
        // }
        if (!oldDoc) {
            this.docs[doc.id] = doc;
        }
        // * exclude from state
        // defineNotNumerableProperties(doc, [/* 'thumbs',  */'type', 'h', 'w', 'file_name',
        // 'file', 'duration', 'downloaded', 'url', 'audioTitle',
        // 'audioPerformer', 'sticker', 'stickerEmoji', 'stickerEmojiRaw',
        // 'stickerSetInput', 'stickerThumbConverted', 'animated', 'supportsStreaming']);
        for (let i = 0, length = doc.attributes.length; i < length; ++i) {
            const attribute = doc.attributes[i];
            switch (attribute._) {
                case 'documentAttributeFilename': {
                    doc.file_name = attribute.file_name;
                    break;
                }
                case 'documentAttributeAudio': {
                    if (doc.type === 'round') {
                        break;
                    }
                    doc.duration = attribute.duration;
                    doc.type = attribute.pFlags.voice && doc.mime_type === EXTENSION_MIME_TYPE_MAP.ogg ? 'voice' : 'audio';
                    break;
                }
                case 'documentAttributeVideo': {
                    doc.duration = attribute.duration;
                    doc.w = attribute.w;
                    doc.h = attribute.h;
                    // apiDoc.supportsStreaming = attribute.pFlags?.supports_streaming/*  && apiDoc.size > 524288 */;
                    if ( /* apiDoc.thumbs &&  */attribute.pFlags.round_message) {
                        doc.type = 'round';
                    }
                    else /* if(apiDoc.thumbs) */ {
                        doc.type = 'video';
                    }
                    break;
                }
                case 'documentAttributeCustomEmoji':
                case 'documentAttributeSticker': {
                    if (attribute.alt !== undefined) {
                        doc.stickerEmojiRaw = attribute.alt;
                    }
                    if (attribute.stickerset) {
                        if (attribute.stickerset._ === 'inputStickerSetEmpty') {
                            delete attribute.stickerset;
                        }
                        else if (attribute.stickerset._ === 'inputStickerSetID') {
                            doc.stickerSetInput = attribute.stickerset;
                        }
                    }
                    // * there can be no thumbs, then it is a document
                    if ( /* apiDoc.thumbs &&  */doc.mime_type === EXTENSION_MIME_TYPE_MAP.webp && (doc.thumbs || getEnvironment().IS_WEBP_SUPPORTED)) {
                        doc.type = 'sticker';
                        doc.sticker = StickerType.Static;
                    }
                    else if (doc.mime_type === EXTENSION_MIME_TYPE_MAP.webm) {
                        // if(!getEnvironment().IS_WEBM_SUPPORTED) {
                        //   break;
                        // }
                        doc.type = 'sticker';
                        doc.sticker = StickerType.WebM;
                        doc.animated = true;
                    }
                    break;
                }
                case 'documentAttributeImageSize': {
                    doc.type = 'photo';
                    doc.w = attribute.w;
                    doc.h = attribute.h;
                    break;
                }
                case 'documentAttributeAnimated': {
                    if ((doc.mime_type === EXTENSION_MIME_TYPE_MAP.gif || doc.mime_type === EXTENSION_MIME_TYPE_MAP.mp4) /*  && apiDoc.thumbs */) {
                        doc.type = 'gif';
                    }
                    doc.animated = true;
                    break;
                }
            }
        }
        if (!doc.mime_type) {
            const ext = (doc.file_name || '').split('.').pop();
            const mappedMimeType = ext && EXTENSION_MIME_TYPE_MAP[ext.toLowerCase()];
            if (mappedMimeType) {
                doc.mime_type = mappedMimeType;
            }
            else {
                switch (doc.type) {
                    case 'gif':
                    case 'video':
                    case 'round':
                        doc.mime_type = EXTENSION_MIME_TYPE_MAP.mp4;
                        break;
                    case 'sticker':
                        doc.mime_type = EXTENSION_MIME_TYPE_MAP.webp;
                        break;
                    case 'audio':
                        doc.mime_type = EXTENSION_MIME_TYPE_MAP.mp3;
                        break;
                    case 'voice':
                        doc.mime_type = EXTENSION_MIME_TYPE_MAP.ogg;
                        break;
                    default:
                        doc.mime_type = 'application/octet-stream';
                        break;
                }
            }
        }
        else if (doc.mime_type === EXTENSION_MIME_TYPE_MAP.pdf) {
            doc.type = 'pdf';
        }
        else if (doc.mime_type === EXTENSION_MIME_TYPE_MAP.gif) {
            doc.type = 'gif';
        }
        else if (doc.mime_type === EXTENSION_MIME_TYPE_MAP.tgs && doc.file_name === 'AnimatedSticker.tgs') {
            doc.type = 'sticker';
            doc.animated = true;
            doc.sticker = StickerType.Lottie;
        }
        if (doc.type === 'voice' || doc.type === 'round') {
            // browser will identify extension
            const attribute = doc.attributes.find((attribute) => attribute._ === 'documentAttributeFilename');
            const ext = attribute && attribute.file_name.split('.').pop();
            const date = formatFilenameTimestamp(new Date(doc.date * 1000));
            doc.file_name = `${doc.type}_${date}${ext ? '.' + ext : ''}`;
        }
        if (appManagersManager.isServiceWorkerOnline &&
            ((doc.type === 'gif' && doc.size > 8e6) ||
                doc.type === 'audio' ||
                doc.type === 'video') /*  || doc.mime_type.indexOf('video/') === 0 */) {
            doc.supportsStreaming = true;
            const cacheContext = this.thumbsStorage.getCacheContext(doc);
            // const supportsHlsStreaming = (altDocuments || []).some((doc) => isDocumentHlsQualityFile(doc));
            /**
             * Need to override when supportsHlsStreaming=true as for some reason the message.media
             * comes first without alt_documents, and later comes with them
             */
            if (!cacheContext.url /*  || supportsHlsStreaming */) {
                this.thumbsStorage.setCacheContextURL(doc, undefined, getDocumentURL(doc /* , {supportsHlsStreaming} */), 0);
            }
        }
        else {
            doc.supportsStreaming = false;
        }
        // for testing purposes
        // doc.supportsStreaming = false;
        // doc.url = ''; // * this will break upload urls
        doc.file_name || (doc.file_name = '');
        /* if(!doc.url) {
          doc.url = this.getFileURL(doc);
        } */
        if (oldDoc) {
            return Object.assign(oldDoc, doc);
        }
        return doc;
    }
    getDoc(docId) {
        return isObject(docId) ? docId : this.docs[docId];
    }
    getDocumentByHash({ sha256, size, mimeType }) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.getDocumentByHash',
            params: {
                sha256,
                size,
                mime_type: mimeType
            },
            processResult: (document) => document._ === 'documentEmpty' ? undefined :
                this.saveDoc(document, {type: 'documentByHash'}),
            processError: (error) => {
                if(error.type !== 'SHA256_HASH_INVALID') throw error;
            }
        });
    }
    downloadDoc(doc, queueId, onlyCache) {
        return this.apiFileManager.downloadMedia({
            media: doc,
            queueId,
            onlyCache
        });
    }
    saveWebPConvertedStrippedThumb(docId, bytes) {
        const doc = this.getDoc(docId);
        if (!doc) {
            return;
        }
        const thumb = doc.thumbs && doc.thumbs.find((thumb) => thumb._ === 'photoStrippedSize');
        if (!thumb) {
            return;
        }
        doc.pFlags.stickerThumbConverted = true;
        thumb.bytes = bytes;
    }
    prepareWallPaperUpload(file) {
        const id = 'wallpaper-upload-' + ++uploadWallPaperTempId;
        const thumb = {
            _: 'photoSize',
            h: 0,
            w: 0,
            location: {},
            size: file.size,
            type: THUMB_TYPE_FULL
        };
        let document = {
            _: 'document',
            access_hash: '',
            attributes: [],
            dc_id: 0,
            file_reference: [],
            id,
            mime_type: file.type,
            size: file.size,
            date: tsNow(true),
            pFlags: {},
            thumbs: [thumb],
            file_name: file.name
        };
        document = this.saveDoc(document);
        this.thumbsStorage.setCacheContextBlob(document, undefined, file, file.size);
        const wallpaper = {
            _: 'wallPaper',
            access_hash: '',
            document: document,
            id,
            slug: id,
            pFlags: {}
        };
        this.uploadingWallPapers[id] = {
            document,
            file
        };
        return wallpaper;
    }
    cancelWallPaperUpload(id) {
        const entry = this.uploadingWallPapers[id];
        if (!entry) {
            return;
        }
        delete this.uploadingWallPapers[id];
        this.thumbsStorage.deleteCacheContext(entry.document);
    }
    uploadWallPaper(id, forChat = false) {
        const { document, file } = this.uploadingWallPapers[id];
        delete this.uploadingWallPapers[id];
        const upload = this.apiFileManager.upload({ file, fileName: file.name });
        return upload.then((inputFile) => {
            return this.apiManager.invokeApi('account.uploadWallPaper', {
                flags: forChat ? 1 : 0,
                for_chat: forChat || undefined,
                file: inputFile,
                mime_type: file.type,
                settings: {
                    _: 'wallPaperSettings',
                    pFlags: {}
                }
            }).then((wallPaper) => {
                assumeType(wallPaper);
                wallPaper.document = this.saveDoc(wallPaper.document);
                this.thumbsStorage.moveCacheContext(document, wallPaper.document);
                return wallPaper;
            });
        }).catch((error) => {
            this.thumbsStorage.deleteCacheContext(document);
            throw error;
        });
    }
    requestDocPart(docId, dcId, offset, limit) {
        var _a, _b;
        var _c;
        const doc = this.getDoc(docId);
        if (!doc) {
            return Promise.reject(makeError('NO_DOC'));
        }
        const set = (_a = (_c = this.requestingDocParts)[docId]) !== null && _a !== void 0 ? _a : (_c[docId] = new Set());
        const onFinish = () => {
            if (set.delete(cancel) &&
                !set.size &&
                this.requestingDocParts[docId] === set) {
                delete this.requestingDocParts[docId];
            }
        };
        let canceled = false;
        const cancel = () => {
            canceled = true;
            onFinish();
        };
        set.add(cancel);
        const promise = this.apiFileManager.requestFilePart({
            // The caller's dcId can come from the service worker's `stream/` URL, which any
            // page can craft; the saved document already knows which DC it lives on.
            dcId: (_b = doc.dc_id) !== null && _b !== void 0 ? _b : dcId,
            location: getDocumentInputFileLocation(doc),
            size: doc.size,
            offset,
            limit,
            checkCancel: () => {
                if (canceled) {
                    throw makeError('DOWNLOAD_CANCELED');
                }
            }
        });
        promise.finally(onFinish);
        return promise;
    }
    cancelDocPartsRequests(docId) {
        const set = this.requestingDocParts[docId];
        if (!set) {
            return;
        }
        for (const cancel of set) {
            cancel();
        }
    }
    fixChromiumMp4(src) {
        const cached = this.fixingChromiumMp4.get(src);
        if (cached) {
            this.fixingChromiumMp4ObjectURLCache.touch(src);
            return cached.promise;
        }
        const entry = {
            promise: undefined
        };
        entry.promise = fetch(src)
            .then((response) => response.arrayBuffer())
            .then((ab) => {
            const u8 = new Uint8Array(ab);
            tryPatchMp4(u8);
            entry.url = this.fixingChromiumMp4ObjectURLCache.create(src, new Blob([u8])).url;
            return entry.url;
        }).catch((error) => {
            if (this.fixingChromiumMp4.get(src) === entry) {
                this.fixingChromiumMp4.delete(src);
                if (entry.url) {
                    this.fixingChromiumMp4ObjectURLCache.delete(src, entry.url);
                }
            }
            throw error;
        });
        this.fixingChromiumMp4.set(src, entry);
        return entry.promise;
    }
    getAltDocsByDocument(docId) {
        return this.altDocsByMainMediaDocument[docId];
    }
}
