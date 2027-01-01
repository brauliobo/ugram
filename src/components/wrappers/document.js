import { isIpRevealingExtension, isIpRevealingMimeType } from '@environment/ipRevealingDocuments';
import MEDIA_MIME_TYPES_SUPPORTED from '@environment/mediaMimeTypesSupport';
import { clearBadCharsAndTrim } from '@helpers/cleanSearchText';
import { formatFullSentTime } from '@helpers/date';
import { simulateClickEvent, attachClickEvent } from '@helpers/dom/clickEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import formatBytes from '@helpers/formatBytes';
import liteMode from '@helpers/liteMode';
import noop from '@helpers/noop';
import appDownloadManager from '@lib/appDownloadManager';
import appImManager from '@lib/appImManager';
import { joinElementsWith } from '@lib/langPack';
import wrapPlainText from '@lib/richTextProcessor/wrapPlainText';
import AudioElement from '@components/audio';
import { emptyMediaListLoaderFactory } from '@components/emptyMediaListLoader';
import confirmationPopup from '@components/confirmationPopup';
import { MiddleEllipsisElement } from '@components/middleEllipsis';
import ProgressivePreloader from '@components/preloader';
import wrapPhoto from '@components/wrappers/photo';
import wrapSenderToPeer from '@components/wrappers/senderToPeer';
import wrapSentTime from '@components/wrappers/sentTime';
import readBlobAsText from '@helpers/blob/readBlobAsText';
import {canGenerateDocumentThumbnail, generateDocumentThumbnail} from '@helpers/documentThumbnails';
import { openMarkdownInstantView } from '@components/markdownInstantView';
import {getPlatformDownloads, getPlatformHost, getPlatformShell, PLATFORM_IDS} from '@/ugram/platform';
import backend, {BACKEND_EVENTS} from '@backend';
import {MAX_FILE_SAVE_SIZE} from '@backend/constants';
import host from '@/host';

export function initDocumentDownloadsSync() {
    backend.events.on(BACKEND_EVENTS.DOCUMENT_DOWNLOADING, (docId) => {
        const elements = Array.from(document.querySelectorAll(`.document[data-doc-id="${docId}"]`));
        elements.forEach((element) => {
            if (element.querySelector('.preloader-container.manual')) {
                simulateClickEvent(element);
            }
        });
    });
}

export default async function wrapDocument({ message, middleware, withTime, fontWeight, voiceAsMusic, showSender, searchContext, loadPromises, autoDownloadSize, lazyLoadQueue, sizeType, cacheContext, fontSize, getSize, canTranscribeVoice, isOut, uploadingFileName, shouldWrapAsVoice, customAudioToTextButton, globalMedia, doc: docOverride, slot, cover }) {
        var _b, _c;
        fontWeight !== null && fontWeight !== void 0 ? fontWeight : (fontWeight = 500);
        sizeType !== null && sizeType !== void 0 ? sizeType : (sizeType = '');
        fontSize !== null && fontSize !== void 0 ? fontSize : (fontSize = 16);
        const noAutoDownload = autoDownloadSize === 0;
        const doc = docOverride !== null && docOverride !== void 0 ? docOverride : (message.media.document || message.media.webpage.document);
        uploadingFileName !== null && uploadingFileName !== void 0 ? uploadingFileName : (uploadingFileName = (_b = message === null || message === void 0 ? void 0 : message.uploadingFileName) === null || _b === void 0 ? void 0 : _b[0]);
        if (doc.type === 'audio' || doc.type === 'voice' || doc.type === 'round') {
            const audioElement = new AudioElement();
            audioElement.withTime = withTime;
            audioElement.message = message;
            if (docOverride)
                audioElement.doc = docOverride;
            if (slot !== undefined) {
                audioElement.mediaSlot = slot;
                // Slotted audio (e.g. poll description / explanation) should not
                // participate in any chat-wide playlist. Use an empty list loader
                // so next/previous navigation is a no-op.
                audioElement.listLoaderFactory = emptyMediaListLoaderFactory;
            }
            audioElement.noAutoDownload = noAutoDownload;
            audioElement.lazyLoadQueue = lazyLoadQueue;
            audioElement.loadPromises = loadPromises;
            audioElement.uploadingFileName = uploadingFileName;
            audioElement.shouldWrapAsVoice = shouldWrapAsVoice;
            audioElement.customAudioToTextButton = customAudioToTextButton;
            audioElement.middleware = middleware;
            audioElement.audio = globalMedia;
            if (globalMedia)
                audioElement.dataset.toBeSkipped = '1';
            if (canTranscribeVoice && doc.type === 'voice')
                audioElement.transcriptionState = 0;
            audioElement.getSize = getSize;
            if(cover)
                audioElement.cover = cover;
            if (voiceAsMusic)
                audioElement.voiceAsMusic = voiceAsMusic;
            if (searchContext)
                audioElement.searchContext = searchContext;
            if (showSender)
                audioElement.showSender = showSender;
            audioElement.dataset.fontWeight = '' + fontWeight;
            audioElement.dataset.fontSize = '' + fontSize;
            audioElement.dataset.sizeType = sizeType;
            if (isOut)
                audioElement.classList.add('is-out');
            await audioElement.render();
            return audioElement;
        }
        const documentName = backend.model.media.documentName(doc);
    const extSplitted = documentName ? documentName.split('.') : '';
        let ext = '';
        ext = extSplitted.length > 1 && Array.isArray(extSplitted) ?
            clearBadCharsAndTrim(extSplitted.pop().split(' ', 1)[0].toLowerCase()) :
            'file';
        const docDiv = document.createElement('div');
        docDiv.classList.add('document', `ext-${ext}`);
        docDiv.dataset.docId = '' + doc.id;
        docDiv.doc = doc;
        // return docDiv;
        const icoDiv = document.createElement('div');
        icoDiv.classList.add('document-ico');
        let icoTextEl;
        const hadContext = !!cacheContext;
        const getCacheContext = () => {
            return hadContext ? cacheContext : host.caches.peekThumbContext(doc);
        };
        cacheContext = getCacheContext();
        let hasThumb = false;
        if ((((_c = doc.thumbs) === null || _c === void 0 ? void 0 : _c.length) || (backend.model.message.isOutgoing(message) && cacheContext.url && doc.type === 'photo')) /*  && doc.mime_type !== 'image/gif' */) {
            docDiv.classList.add('document-with-thumb');
            hasThumb = true;
            const imgs = [];
            // ! WARNING, use thumbs for check when thumb will be generated for media
            if (backend.model.message.isOutgoing(message) && ['photo', 'video'].includes(doc.type) && cacheContext.url) {
                icoDiv.innerHTML = `<img src="${cacheContext.url}">`;
                imgs.push(icoDiv.firstElementChild);
            }
            else {
                const perf = performance.now();
                const wrapped = await wrapPhoto({
                    photo: doc,
                    message: null,
                    container: icoDiv,
                    boxWidth: 54,
                    boxHeight: 54,
                    loadPromises,
                    withoutPreloader: true,
                    lazyLoadQueue,
                    size: backend.model.media.choosePhotoSize(doc, 54, 54, true),
                    middleware
                });
                // console.log('was wrapping photo', performance.now() - perf);
                icoDiv.style.width = icoDiv.style.height = '';
                if (wrapped.images.thumb)
                    imgs.push(wrapped.images.thumb);
                if (wrapped.images.full)
                    imgs.push(wrapped.images.full);
            }
            imgs.forEach((img) => img.classList.add('document-thumb'));
        }
        else {
            icoTextEl = document.createElement('span');
            icoTextEl.classList.add('document-ico-text');
            icoTextEl.innerText = ext;
            icoDiv.append(icoTextEl);
        }
        // let fileName = stringMiddleOverflow(doc.file_name || 'Unknown.file', 26);
        const fileName = documentName ? wrapPlainText(documentName) : 'Unknown.file';
        const descriptionEl = document.createElement('div');
        descriptionEl.classList.add('document-description');
        const bytesContainer = document.createElement('span');
        const bytesEl = formatBytes(doc.size);
        const bytesJoiner = ' / ';
        const descriptionParts = [bytesEl];
        if (withTime) {
            descriptionParts.push(formatFullSentTime(backend.model.message.date(message)));
        }
        if (showSender) {
            descriptionParts.push(await wrapSenderToPeer(message));
        }
        if (!withTime && !showSender) {
            const b = document.createElement('span');
            const bytesMaxEl = formatBytes(doc.size);
            b.append(bytesJoiner, bytesMaxEl);
            b.style.visibility = 'hidden';
            descriptionParts.push(b);
        }
        docDiv.innerHTML = `
  ${(cacheContext.downloaded && !uploadingFileName) || !backend.model.message.id(message) || !hasThumb ? '' : `<div class="document-download"></div>`}
  <div class="document-name"></div>
  <div class="document-size"></div>
  `;
        const nameDiv = docDiv.querySelector('.document-name');
        const middleEllipsisEl = new MiddleEllipsisElement();
        middleEllipsisEl.dataset.fontWeight = '' + fontWeight;
        middleEllipsisEl.dataset.fontSize = '' + fontSize;
        middleEllipsisEl.dataset.sizeType = sizeType;
        middleEllipsisEl.getSize = getSize;
        middleEllipsisEl.textContent = fileName;
        // setInnerHTML(middleEllipsisEl, fileName);
        // * new media popup
        if (!backend.model.message.id(message)) {
            docDiv.classList.add('downloaded');
        }
        nameDiv.append(middleEllipsisEl);
        if (showSender) {
            nameDiv.append(wrapSentTime(message));
        }
        const sizeDiv = docDiv.querySelector('.document-size');
        bytesContainer.append(...joinElementsWith(descriptionParts, ' · '));
        sizeDiv.append(bytesContainer);
        docDiv.prepend(icoDiv);
        if (!uploadingFileName && backend.model.message.isOutgoing(message) && !backend.model.message.id(message)) {
            return docDiv;
        }
        const nativeFileKey = doc?.id ? `doc_${doc.id}` : '';
        const isAndroidNative = getPlatformHost().id === PLATFORM_IDS.ANDROID;
        const nativeDownloads = getPlatformDownloads();
        const isAlreadySavedOnNativeDisk = () => Boolean(
            isAndroidNative &&
            nativeFileKey &&
            typeof nativeDownloads?.hasFile === 'function' &&
            nativeDownloads.hasFile(nativeFileKey)
        );
        const canSaveToCache = doc.size <= MAX_FILE_SAVE_SIZE || isAndroidNative;
        let downloadDiv, preloader = null;
        const onLoad = () => {
            docDiv.classList.remove('downloading');
            if ( /* !hasThumb ||  */(doc.size > MAX_FILE_SAVE_SIZE && !uploadingFileName)) {
                preloader.setManual();
                preloader.attach(downloadDiv);
                preloader.preloader.classList.add('manual');
                preloader.setDownloadFunction(load);
                return;
            }
            if (canSaveToCache) {
                docDiv.classList.add('downloaded');
            }
            if (downloadDiv) {
                if (downloadDiv !== icoDiv) {
                    const _downloadDiv = downloadDiv;
                    setTimeout(() => {
                        _downloadDiv.remove();
                    }, 200);
                }
                downloadDiv = null;
            }
            if (preloader) {
                preloader = null;
            }
        };
        const addByteProgress = (promise) => {
            docDiv.classList.add('downloading');
            const sizeContainer = document.createElement('span');
            const _bytesContainer = formatBytes(doc.size);
            sizeContainer.style.position = 'absolute';
            sizeContainer.style.left = '0';
            promise.then(onLoad, noop).finally(() => {
                // sizeContainer.replaceWith(bytesContainer);
                bytesContainer.style.visibility = '';
                sizeContainer.remove();
                // b && b.classList.remove('hide');
            });
            // b && b.classList.add('hide');
            const format = (bytes) => formatBytes(bytes);
            let d = format(0);
            bytesContainer.style.visibility = 'hidden';
            // bytesContainer.replaceWith(sizeContainer);
            sizeContainer.append(d, bytesJoiner, _bytesContainer);
            bytesContainer.parentElement.append(sizeContainer);
            promise.addNotifyListener((progress) => {
                const _d = format(progress.done);
                d.replaceWith(_d);
                d = _d;
            });
        };
        // ! DO NOT USE ASYNC/AWAIT HERE ! SAFARI WON'T LET DOWNLOAD THE FILE BECAUSE OF ASYNC
        const load = (e) => {
            var _a;
            const save = !e || e.isTrusted;
            const doc = docDiv.doc;
            // const doc = await managers.appDocsManager.getDoc(docDiv.dataset.docId);
            let download;
      const mimeType = backend.model.media.mimeType(doc);
            const queueId = appImManager.chat.bubbles ? appImManager.chat.bubbles.lazyLoadQueue.queueId : undefined;
            if (!save) {
                download = appDownloadManager.downloadToDisc({ media: doc, queueId }, true);
            }
            else if (ext === 'md' || ext === 'markdown' || /^text\/(x-)?markdown\b/i.test(mimeType || '')) {
                download = appDownloadManager.downloadMedia({ media: doc, queueId });
                download.then(readBlobAsText).then((raw) => {
                    openMarkdownInstantView({
                        raw
                    });
                }).catch(noop);
            }
            else if (doc.type === 'pdf' && false) {
                const canOpenAfter = /* managers.appDocsManager.downloading.has(doc.id) ||  */ !preloader || preloader.detached;
                download = appDownloadManager.downloadMediaURL({ media: doc, queueId });
                if (canOpenAfter) {
                    download.then(() => {
                        setTimeout(async() => {
                            const url = (getCacheContext()).url;
                            getPlatformShell().openExternal?.(url);
                        }, liteMode.isAvailable('animations') ? 250 : 0);
                    });
                }
            }
            else if (MEDIA_MIME_TYPES_SUPPORTED.has(mimeType) &&
                ((_a = doc.thumbs) === null || _a === void 0 ? void 0 : _a.length) &&
                canSaveToCache) {
                download = appDownloadManager.downloadMediaURL({ media: doc, queueId });
            }
            else if (isAndroidNative && typeof nativeDownloads?.openFile === 'function') {
                if (isAlreadySavedOnNativeDisk()) {
                    docDiv.classList.add('downloaded');
                    void nativeDownloads.openFile(nativeFileKey, mimeType || '');
                    return;
                }
                download = appDownloadManager.downloadToDisc({
                    media: doc,
                    queueId,
                    fileKey: nativeFileKey,
                    openAfterSave: true
                });
            }
            else {
                download = appDownloadManager.downloadToDisc({
                    media: doc,
                    queueId,
                    peerId: message?.peerId,
                    mid: backend.model.message.id(message)
                });
                if (isIpRevealingMimeType(mimeType) || isIpRevealingExtension(ext)) {
                    confirmationPopup({
                        descriptionLangKey: 'Chat.File.QuickLook.Svg',
                        button: {
                            langKey: 'OK',
                            isCancel: true
                        }
                    });
                }
            }
            download.catch(() => {
                docDiv.classList.remove('downloading');
            });
            if (downloadDiv) {
                preloader.attach(downloadDiv, true, download);
                addByteProgress(download);
            }
        };
        const { fileName: downloadFileName } = backend.model.media.downloadDetails({ media: doc, downloadId: '1' });
        if(backend.supports('files.downloadControl') && await backend.files.isDownloading(downloadFileName)) {
            downloadDiv = docDiv.querySelector('.document-download') || icoDiv;
            const promise = appDownloadManager.downloadToDisc({ media: doc }, true);
            preloader = new ProgressivePreloader();
            preloader.attach(downloadDiv, false, promise);
            preloader.setDownloadFunction(load);
            addByteProgress(promise);
        }
        else if ((!cacheContext.downloaded && !isAlreadySavedOnNativeDisk()) || uploadingFileName) {
            downloadDiv = docDiv.querySelector('.document-download') || icoDiv;
            preloader = new ProgressivePreloader({
                isUpload: !!uploadingFileName
            });
            if (!uploadingFileName) {
                preloader.construct();
                preloader.setManual();
                preloader.attach(downloadDiv);
                preloader.setDownloadFunction(load);
                if (autoDownloadSize !== undefined && autoDownloadSize >= doc.size) {
                    simulateClickEvent(preloader.preloader);
                }
            }
            else {
                const uploadPromise = appDownloadManager.getUpload(uploadingFileName);
                preloader.attachPromise(uploadPromise);
                preloader.attach(downloadDiv);
                addByteProgress(uploadPromise);
            }
        }
        if(!hasThumb && canGenerateDocumentThumbnail(doc)) {
            let thumbRequested = false;
            const loadGeneratedThumb = () => {
                if(thumbRequested || (middleware && !middleware())) {
                    return Promise.resolve();
                }
                thumbRequested = true;
                return generateDocumentThumbnail({
                    doc,
                    middleware,
                    size: 108,
                    queueId: lazyLoadQueue?.queueId,
                    autoDownload: !noAutoDownload
                }).then((dataUrl) => {
                    if(!dataUrl || (middleware && !middleware())) {
                        return;
                    }
                    const img = document.createElement('img');
                    img.className = 'document-thumb';
                    img.decoding = 'async';
                    img.alt = '';
                    img.src = dataUrl;
                    icoTextEl?.remove();
                    icoDiv.prepend(img);
                    docDiv.classList.add('document-with-thumb');
                }).catch(noop);
            };

            if(lazyLoadQueue && typeof lazyLoadQueue.push === 'function') {
                lazyLoadQueue.push({
                    div: icoDiv,
                    load: loadGeneratedThumb
                });
            } else if(typeof IntersectionObserver !== 'undefined') {
                const observer = new IntersectionObserver((entries) => {
                    for(const entry of entries) {
                        if(entry.isIntersecting) {
                            observer.disconnect();
                            void loadGeneratedThumb();
                            break;
                        }
                    }
                }, {rootMargin: '200px'});
                observer.observe(icoDiv);
                middleware?.onClean?.(() => observer.disconnect());
            } else {
                void loadGeneratedThumb();
            }
        }
        if (isAlreadySavedOnNativeDisk() && !uploadingFileName) {
            docDiv.classList.add('downloaded');
        }
        attachClickEvent(docDiv, (e) => {
            if (findUpClassName(e.target, 'time')) { // prevent downloading by clicking on time
                return;
            }
            if (preloader) {
                preloader.onClick(e);
            }
            else {
                load(e);
            }
        });
        return docDiv;
    }
