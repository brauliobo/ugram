import partition from '@helpers/array/partition';
import assumeType from '@helpers/assumeType';
import { formatDate } from '@helpers/date';
import htmlToDocumentFragment from '@helpers/dom/htmlToDocumentFragment';
import { getRestrictionReason } from '@helpers/restrictions';
import limitSymbols from '@helpers/string/limitSymbols';
import I18n, { i18n, UNSUPPORTED_LANG_PACK_KEY } from '@lib/langPack';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import sortEntities from '@backend/richText/sortEntities';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import wrapPlainText from '@lib/richTextProcessor/wrapPlainText';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import wrapTextWithEntities from '@lib/richTextProcessor/wrapTextWithEntities';
import Icon from '@components/icon';
import TranslatableMessage from '@components/translatableMessage';
import wrapMessageActionTextNew from '@components/wrappers/messageActionTextNew';
import { wrapMessageGiveawayResults } from '@components/wrappers/messageActionTextNewUnsafe';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import { flattenRichMessageSummary } from '@lib/richMessage';
import backend from '@backend';
import {EntityKind, ExtendedMediaKind, MediaKind} from '@backend/model';
export default async function wrapMessageForReply(options) {
        var _a, _c;
        let textMessage = options.text === undefined ? options.message : undefined;
        (_a = options.text) !== null && _a !== void 0 ? _a : (options.text = backend.model.message.text(options.message));
        const { message, usingMids, plain, withoutMediaType } = options;
        const parts = [];
        let hasGroupedKey = false;
        const addPart = (langKey, part, args) => {
            if (langKey) {
                if (part === undefined && hasGroupedKey) {
                    return;
                }
                part = plain ? I18n.format(langKey, true, args) : i18n(langKey, args);
            }
            if (plain) {
                parts.push(part);
            }
            else {
                const el = document.createElement('span');
                el.append(part); // * every rich part is already a node — a string here is plain text, never markup
                parts.push(el);
            }
        };
        const accountBackend = options.accountBackend || backend;
        const getMyId = () => options.accountBackend ? options.accountBackend.session.getMyId() : (backend.session.peekMyId() ?? backend.session.getMyId());
        const isRestricted = backend.model.message.isRestricted(message);
        const isSelfDestructingMedia = !!backend.model.media.selfDestructSeconds(message.media);
        const someRichTextOptions = Object.assign(Object.assign({}, options), {
            noLinebreaks: true,
            noLinks: true,
            noTextFormat: options.noTextFormat ?? false
        });
        let entities = (_c = message.totalEntities) !== null && _c !== void 0 ? _c : message.entities;
        const applyRichMessageSummary = () => {
            const richMessage = backend.model.message.richDocument(message);
            if (!richMessage) {
                return false;
            }
            const summary = flattenRichMessageSummary(richMessage);
            options.text = summary.text;
            entities = summary.entities;
            return true;
        };
        if (message.media && !isRestricted) {
            assumeType(message);
            let usingFullGrouped = true;
            const groupedId = backend.model.message.groupedId(message);
            if (groupedId) {
                const album = await accountBackend.messages.getAlbum(groupedId);
                if (usingMids) {
                    const mids = album.map((item) => item.mid);
                    if (usingMids.length === mids.length) {
                        for (const mid of mids) {
                            if (!usingMids.includes(mid)) {
                                usingFullGrouped = false;
                                break;
                            }
                        }
                    }
                    else {
                        usingFullGrouped = false;
                    }
                }
                if (usingFullGrouped) {
                    const groupedText = accountBackend.model.message.groupedText(album);
                    textMessage = groupedText;
                    options.text = (groupedText === null || groupedText === void 0 ? void 0 : groupedText.message) || '';
                    entities = (groupedText === null || groupedText === void 0 ? void 0 : groupedText.totalEntities) || [];
                    if (!withoutMediaType) {
                        addPart('AttachAlbum');
                        hasGroupedKey = true;
                    }
                }
            }
            else {
                usingFullGrouped = false;
            }
            async function addSelfDestructingMediaPart(langPackKeyPart, media) {
                    const out = backend.model.message.isOut(message);
                    addPart(`SelfDestructingOnMobile.${langPackKeyPart}${!media ? '.Expired' : (out ? '.You' : '')}`, undefined, [!out && (await wrapPeerTitle({ peerId: backend.model.message.senderPeerId(message), accountBackend: options.accountBackend, useManagers: !!options.accountBackend }))]);
                    options.text = '';
                    entities = [];
                }
            let i = 1;
            const media = message.media;
            const mediaKind = backend.model.media.kind(media);
            const mediaDoc = mediaKind === MediaKind.DOCUMENT ? media.document : undefined;
            const docFileName = backend.model.media.documentName(mediaDoc) ||
                backend.model.media.fileName(mediaDoc) ||
                '';
            const docAudioAttr = backend.model.media.musicAttribute(mediaDoc);
            const isNamedDocument = Boolean(
                mediaDoc &&
                mediaDoc.type !== 'video' &&
                mediaDoc.type !== 'voice' &&
                mediaDoc.type !== 'round' &&
                mediaDoc.type !== 'gif' &&
                mediaDoc.type !== 'sticker' &&
                !backend.model.media.hasVideo(media) &&
                !backend.model.media.isVoice(media) &&
                !backend.model.media.isRound(media) &&
                (mediaDoc.type === 'audio' || docAudioAttr || docFileName)
            );
            if ((!usingFullGrouped && !withoutMediaType) || !options.text || isNamedDocument || isSelfDestructingMedia) {
                switch (mediaKind) {
                    case MediaKind.PHOTO:
                        if (isSelfDestructingMedia) {
                            await addSelfDestructingMediaPart('Photo', media.photo);
                        }
                        else {
                            addPart('AttachPhoto');
                        }
                        break;
                    case MediaKind.DICE:
                        addPart(undefined, plain ? media.emoticon : wrapEmojiText(media.emoticon));
                        break;
                    case MediaKind.VENUE: {
                        options.text = media.title;
                        textMessage = undefined;
                        addPart('AttachLocation');
                        break;
                    }
                    case MediaKind.GEO:
                        addPart('AttachLocation');
                        break;
                    case MediaKind.GEO_LIVE:
                        addPart('AttachLiveLocation');
                        break;
                    case MediaKind.POLL:
                        const pre = '📊' + ' ';
                        if (plain) {
                            const f = pre + media.poll.question.text;
                            addPart(undefined, f);
                        }
                        else {
                            const textWithEntities = wrapTextWithEntities(media.poll.question);
                            const fragment = wrapRichText(textWithEntities.text, Object.assign(Object.assign({}, someRichTextOptions), { entities: textWithEntities.entities }));
                            fragment.prepend(wrapEmojiText(pre));
                            addPart(undefined, fragment);
                        }
                        break;
                    case MediaKind.CONTACT:
                        addPart('AttachContact');
                        break;
                    case MediaKind.GAME: {
                        const f = '🎮' + ' ' + media.game.title;
                        addPart(undefined, plain ? f : wrapEmojiText(f));
                        break;
                    }
                    case MediaKind.DOCUMENT: {
                        const document = media.document;
                        if ((document === null || document === void 0 ? void 0 : document.type) === 'video' || backend.model.media.hasVideo(media)) {
                            if (isSelfDestructingMedia) {
                                await addSelfDestructingMediaPart('Video', document);
                            }
                            else {
                                addPart('AttachVideo');
                            }
                        }
                        else if ((document === null || document === void 0 ? void 0 : document.type) === 'voice' || backend.model.media.isVoice(media)) {
                            if (isSelfDestructingMedia) {
                                await addSelfDestructingMediaPart('Voice', document);
                            }
                            else {
                                addPart('AttachAudio');
                            }
                        }
                        else if ((document === null || document === void 0 ? void 0 : document.type) === 'round' || backend.model.media.isRound(media)) {
                            if (isSelfDestructingMedia) {
                                await addSelfDestructingMediaPart('Round', document);
                            }
                            else {
                                addPart('AttachRound');
                            }
                        }
                        else if (document.type === 'gif') {
                            addPart('AttachGif');
                        }
                        else if (document.type === 'sticker') {
                            const i = parts.length;
                            if (document.stickerEmojiRaw) {
                                const f = document.stickerEmojiRaw + ' ';
                                addPart(undefined, plain ? f : wrapEmojiText(f));
                            }
                            addPart('AttachSticker');
                            // will combine two parts into one
                            const p = parts.splice(i, 2);
                            if (plain)
                                parts.push(p[0] + (p[1] ? p[1] : ''));
                            else {
                                const span = window.document.createElement('span');
                                span.append(...p);
                                parts.push(span);
                            }
                            options.text = '';
                        }
                        else if (document.type === 'audio' || docAudioAttr) {
                            const attribute = docAudioAttr && (docAudioAttr.title || docAudioAttr.performer) ? docAudioAttr : undefined;
                            const label = attribute ? [attribute.title, attribute.performer].filter(Boolean).join(' - ') : docFileName;
                            if (label) {
                                const f = (withoutMediaType ? '' : '🎵 ') + label;
                                addPart(undefined, plain ? f : wrapEmojiText(f));
                            } else {
                                addPart('AttachMusic');
                            }
                        }
                        else if (docFileName) {
                            addPart(undefined, plain ? docFileName : wrapEmojiText(docFileName));
                        }
                        else {
                            addPart('AttachDocument');
                        }
                        break;
                    }
                    case MediaKind.INVOICE: {
                        if (backend.model.media.extendedMediaKind(backend.model.media.extendedMedia(media)) === ExtendedMediaKind.PREVIEW) {
                            addPart(undefined, plain ? media.description : wrapEmojiText(media.description));
                        }
                        else {
                            addPart(undefined, plain ? media.title : wrapEmojiText(media.title));
                        }
                        break;
                    }
                    case MediaKind.UNSUPPORTED: {
                        if (applyRichMessageSummary()) {
                            break;
                        }
                        addPart(UNSUPPORTED_LANG_PACK_KEY);
                        break;
                    }
                    case MediaKind.STORY: {
                        if (backend.model.media.isViaMention(media)) {
                            const storyPeerId = backend.model.peer.peerId(media.peer);
                            const isMyStory = storyPeerId === (await getMyId());
                            addPart(isMyStory ? 'StoryMentionYou' : 'StoryMention', undefined, [await wrapPeerTitle({ peerId: isMyStory ? message.peerId : storyPeerId, plainText: plain, accountBackend: options.accountBackend, useManagers: !!options.accountBackend })]);
                        }
                        else {
                            addPart('Story');
                        }
                        break;
                    }
                    case MediaKind.PHOTO_EXTERNAL:
                    case MediaKind.DOCUMENT_EXTERNAL:
                    case MediaKind.WEB_PAGE: {
                        break;
                    }
                    case MediaKind.GIVEAWAY: {
                        const {untilDate, quantity} = backend.model.media.giveawayDetails(media);
                        const date = formatDate(new Date(untilDate * 1000));
                        addPart('Giveaway.ToBeSelectedFull', undefined, [i18n('Giveaway.ToBeSelected', [quantity, plain ? date.textContent : date])]);
                        break;
                    }
                    case MediaKind.GIVEAWAY_RESULTS: {
                        const { langPackKey, args } = wrapMessageGiveawayResults(media, plain);
                        addPart(langPackKey, undefined, args);
                        break;
                    }
                    case MediaKind.PAID_MEDIA: {
                        const extendedMedia = backend.model.media.extendedMedia(media);
                        const [photos, videos] = partition(extendedMedia, (item) => {
                            if (backend.model.media.extendedMediaKind(item) === ExtendedMediaKind.PREVIEW) {
                                return backend.model.media.extendedDuration(item) === undefined;
                            }
                            return backend.model.media.kind(item.media) === MediaKind.PHOTO;
                        });
                        if (!plain) {
                            i += 2;
                            addPart(undefined, Icon('star', 'xtr-icon'));
                            addPart(undefined, ' ');
                        }
                        const length = photos.length + videos.length;
                        if (length < 2) {
                            addPart(photos.length ? 'AttachPhoto' : 'AttachVideo');
                            break;
                        }
                        addPart(photos.length && videos.length ? 'Media' : photos.length ? 'Photos' : 'Videos', undefined, [length]);
                        break;
                    }
                    case MediaKind.TODO: {
                        addPart(undefined, plain ? media.todo.title.text : wrapEmojiText(media.todo.title.text, false, media.todo.title.entities));
                        break;
                    }
                    default:
                        if (mediaKind === MediaKind.EMPTY && media?.url) {
                            break;
                        }
                        if (applyRichMessageSummary()) {
                            break;
                        }
                        addPart(UNSUPPORTED_LANG_PACK_KEY);
                        options.text = '';
                        break;
                }
            }
            const length = parts.length;
            for (; i < length; i += 2) {
                parts.splice(i, 0, ', ');
            }
            if (options.text && length) {
                parts.push(', ');
            }
        }
        if (message.action) {
            const actionWrapped = await wrapMessageActionTextNew(Object.assign(Object.assign({}, options), { noLinks: true, noTextFormat: true }));
            if (actionWrapped) {
                addPart(undefined, actionWrapped);
            }
        }
        if (isRestricted) {
            options.text = getRestrictionReason(backend.model.message.restrictionReasons(message)).text;
            textMessage = undefined;
            entities = [];
        }
        if (options.text) {
            options.text = limitSymbols(options.text, 100);
            entities !== null && entities !== void 0 ? entities : (entities = parseEntities(options.text));
            if (plain) {
                parts.push(wrapPlainText(options.text, entities));
            }
            else {
                // let entities = parseEntities(text.replace(/\n/g, ' '));
                const messagePeerId = message.peerId;
                const shouldHideCode = [backend.constants.servicePeerId, backend.constants.verificationCodesPeerId].includes(messagePeerId);
                const codeRegex = messagePeerId === backend.constants.servicePeerId ? /[\d\-]{5,7}/ : /[\d\-]{3,8}/;
                if (shouldHideCode &&
                    backend.model.message.senderPeerId(message) === message.peerId) {
                    const match = options.text.match(codeRegex);
                    if (match) {
                        entities = entities.slice();
                        entities.push(backend.model.entity.create(EntityKind.SPOILER, {
                            offset: match.index,
                            length: match[0].length
                        }));
                        sortEntities(entities);
                    }
                }
                let what;
                if (options.canTranslate) {
                    what = TranslatableMessage({
                        peerId: message.peerId,
                        ...(!textMessage || backend.model.message.richDocument(textMessage) ? {
                            textWithEntities: backend.model.entity.createTextWithEntities(options.text, entities)
                        } : {
                            message: textMessage
                        }),
                        richTextOptions: someRichTextOptions,
                        middleware: options.middleware,
                        onTextWithEntities: (textWithEntities) => {
                            return Object.assign(Object.assign({}, textWithEntities), { text: limitSymbols(textWithEntities.text, 100) });
                        }
                    });
                }
                else {
                    what = wrapRichText(options.text, Object.assign(Object.assign({}, someRichTextOptions), { entities }));
                    what = htmlToDocumentFragment(what);
                }
                parts.push(what);
            }
        }
        if (plain) {
            return parts.join('');
        }
        else {
            const fragment = document.createDocumentFragment();
            fragment.append(...parts);
            return fragment;
        }
    }
