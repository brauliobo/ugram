import { SITE_HASHTAGS } from '.';
import { EmojiVersions } from '@config/emoji';
import IS_EMOJI_SUPPORTED from '@environment/emojiSupport';
import buildURLHash from '@helpers/buildURLHash';
import copy from '@helpers/object/copy';
import encodeEntities from '@helpers/string/encodeEntities';
import encodeSpoiler from '@lib/richTextProcessor/encodeSpoiler';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import setBlankToAnchor from '@lib/richTextProcessor/setBlankToAnchor';
import setExternalToAnchor from '@helpers/electronHelpers';
import {getPlatformHost} from '@/ugram/platform';
import wrapUrl from '@lib/richTextProcessor/wrapUrl';
import EMOJI_VERSIONS_SUPPORTED from '@environment/emojiVersionsSupport';
import { CLICK_EVENT_NAME } from '@helpers/dom/clickEvent';
import IS_CUSTOM_EMOJI_SUPPORTED from '@environment/customEmojiSupport';
import BOM from '@helpers/string/bom';
import wrapTelegramUrlToAnchor from '@lib/richTextProcessor/wrapTelegramUrlToAnchor';
import { IS_FIREFOX } from '@environment/userAgent';
import CustomEmojiElement from '@lib/customEmoji/element';
import { CustomEmojiRendererElement } from '@lib/customEmoji/renderer';
import { setDirection } from '@helpers/dom/setInnerHTML';
import I18n, { i18n } from '@lib/langPack';
import Icon from '@components/icon';
import { CodeLanguageAliases, highlightCode } from '@/codeLanguages';
import callbackify from '@helpers/callbackify';
import findIndexFrom from '@helpers/array/findIndexFrom';
import { observeResize } from '@components/resizeObserver';
import DotRenderer from '@components/dotRenderer';
import isSuspiciousUrl from '@helpers/string/isSuspiciousUrl';
import formatFormattedDate from '@helpers/date/formatFormattedDate';
import formatRelativeTime from '@helpers/date/formatRelativeTime';
import tsNow from '@helpers/tsNow';
export const ENTITY_ELEMENT_MAP = new WeakMap();
const UNSUPPORTED_EMOJI_UNICODES = new Set();
if(IS_EMOJI_SUPPORTED) {
    for(const version in EmojiVersions) {
        if(version && !EMOJI_VERSIONS_SUPPORTED[version]) {
            const emojiData = EmojiVersions[version];
            for(const unicode in emojiData) {
                if(Object.prototype.hasOwnProperty.call(emojiData, unicode)) {
                    UNSUPPORTED_EMOJI_UNICODES.add(unicode);
                }
            }
        }
    }
}
function createMarkupFormatting(formatting, element = document.createElement('span')) {
    const str = 'markup-' + formatting;
    element.style.fontFamily = str;
    element.classList.add('is-markup');
    element.dataset.markup = str;
    return element;
}
function onQuoteResize(entry) {
    const target = entry.target;
    if (target.ignoreQuoteResize) {
        if (Date.now() < target.ignoreQuoteResize) {
            return;
        }
        delete target.ignoreQuoteResize;
    }
    const scrollHeight = target.scrollHeight;
    if (!scrollHeight) {
        return;
    }
    const padding = entry.contentRect.bottom - entry.contentRect.height + entry.contentRect.top;
    // const margin = (entry.borderBoxSize[0].blockSize - entry.contentBoxSize[0].blockSize) * 2;
    const margin = 0;
    const diff = scrollHeight - padding - margin - Math.floor(entry.contentRect.height);
    const isExpanded = diff <= 1;
    // console.log('quote resize', entry, scrollHeight, entry.contentRect.height, isExpanded, diff);
    target.style.setProperty('--quote-max-height', scrollHeight + 'px');
    target.classList.toggle('is-truncated', !isExpanded);
}
function makeQuoteCollapsable(element) {
    element.classList.add('quote-like-collapsable');
    const collapseIcon = document.createElement('span');
    collapseIcon.classList.add('quote-like-icon', 'quote-like-collapse');
    element.append(collapseIcon);
    return observeResize(element, onQuoteResize);
}
/**
 * * Expecting correctly sorted nested entities (RichTextProcessor.sortEntities)
 */
export default function wrapRichText(text, options = {}) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k;
    const fragment = document.createDocumentFragment();
    if (!text) {
        return fragment;
    }
    const nasty = (_a = options.nasty) !== null && _a !== void 0 ? _a : (options.nasty = {
        i: 0,
        usedLength: 0,
        text
    });
    const wrapSomething = (wrapElement, noFiller) => {
        const element = document.createElement('span');
        // element.append(BOM, a, BOM);
        if (options.wrappingDraft) {
            element.contentEditable = 'false';
        }
        // element.style.display = 'inline-block';
        element.classList.add('input-something');
        element.append(/* BOM,  */ wrapElement);
        (lastElement || fragment).append(element);
        wrapElement.classList.add('input-selectable');
        // if(wrapElement instanceof HTMLImageElement) {
        //   element.prepend(f());
        // } else {
        !noFiller && wrapElement.append(createCustomFiller(true));
        // }
        customWraps.add(element);
        return element;
    };
    options.isSelectable || (options.isSelectable = options.wrappingDraft);
    const customEmojis = (_b = options.customEmojis) !== null && _b !== void 0 ? _b : (options.customEmojis = new Map());
    const customWraps = (_c = options.customWraps) !== null && _c !== void 0 ? _c : (options.customWraps = new Set());
    const entities = (_d = options.entities) !== null && _d !== void 0 ? _d : (options.entities = parseEntities(nasty.text));
    const passEntities = (_e = options.passEntities) !== null && _e !== void 0 ? _e : (options.passEntities = {});
    const contextSite = (_f = options.contextSite) !== null && _f !== void 0 ? _f : (options.contextSite = 'Telegram');
    const contextExternal = contextSite !== 'Telegram';
    const textLength = nasty.text.length;
    const length = entities.length;
    let lastElement;
    for (; nasty.i < length; ++nasty.i) {
        let entity = entities[nasty.i];
        // * check whether text was sliced
        // TODO: consider about moving it to other function
        if (entity.offset >= textLength) {
            if (entity._ !== 'messageEntityCaret') { // * can set caret to the end
                continue;
            }
        }
        else if ((entity.offset + entity.length) > textLength) {
            entity = copy(entity);
            // entity.length = entity.offset + entity.length - textLength;
            entity.length = textLength - entity.offset;
        }
        if (entity.length) {
            nasty.lastEntity = entity;
        }
        let nextEntity = entities[nasty.i + 1];
        const startOffset = entity.offset;
        const endOffset = startOffset + entity.length;
        const endPartOffset = Math.min(endOffset, (_g = nextEntity === null || nextEntity === void 0 ? void 0 : nextEntity.offset) !== null && _g !== void 0 ? _g : 0xFFFF);
        const fullEntityText = nasty.text.slice(startOffset, endOffset);
        const sliced = nasty.text.slice(startOffset, endPartOffset);
        let partText = sliced;
        if (nasty.usedLength < startOffset) {
            (lastElement || fragment).append(nasty.text.slice(nasty.usedLength, startOffset));
        }
        if (lastElement) {
            lastElement = fragment;
        }
        nasty.usedLength = endPartOffset;
        let element, property, usedText = false, processingBlockElement = false;
        switch (entity._) {
            case 'messageEntityBold': {
                if (!options.noTextFormat) {
                    if (options.wrappingDraft) {
                        element = createMarkupFormatting('bold');
                    }
                    else {
                        element = document.createElement('strong');
                    }
                }
                break;
            }
            case 'messageEntityItalic': {
                if (!options.noTextFormat) {
                    if (options.wrappingDraft) {
                        element = createMarkupFormatting('italic');
                    }
                    else {
                        element = document.createElement('em');
                    }
                }
                break;
            }
            case 'messageEntityStrike': {
                if (options.wrappingDraft) {
                    element = createMarkupFormatting('strikethrough');
                    // element = document.createElement('span');
                    // const styleName = IS_SAFARI ? 'text-decoration' : 'text-decoration-line';
                    // element.style.cssText = `${styleName}: line-through;`;
                    // element.style.fontFamily = 'markup-strikethrough';
                }
                else /*  if(!options.noTextFormat) */ {
                    element = document.createElement('del');
                }
                break;
            }
            case 'messageEntityUnderline': {
                if (options.wrappingDraft) {
                    element = createMarkupFormatting('underline');
                    // element = document.createElement('span');
                    // const styleName = IS_SAFARI ? 'text-decoration' : 'text-decoration-line';
                    // element.style.cssText = `${styleName}: underline;`;
                    // element.style.fontFamily = 'markup-underline';
                }
                else if (!options.noTextFormat) {
                    element = document.createElement('u');
                }
                break;
            }
            case 'messageEntityPre':
            case 'messageEntityCode': {
                const entityLanguage = entity.language;
                if (options.wrappingDraft) {
                    element = createMarkupFormatting('monospace');
                    if (entityLanguage) {
                        element.dataset.language = entityLanguage;
                    }
                    // element = document.createElement('span');
                    // element.style.fontFamily = 'var(--font-monospace)';
                    // element.style.fontFamily = 'markup-monospace';
                }
                else if(entity._ === 'messageEntityPre' && !options.noTextFormat && !options.noLinebreaks) {
                    const container = document.createElement('pre');
                    const content = document.createElement('div');
                    content.classList.add('code-content');
                    element = document.createElement('code');
                    element.classList.add('code-code');
                    fragment.append(container);
                    content.append(element);
                    container.classList.add('quote-like', 'quote-like-border', 'code');
                    const languageName = CodeLanguageAliases[entityLanguage.toLowerCase()];
                    const header = document.createElement('div');
                    header.classList.add('code-header');
                    const headerName = document.createElement('span');
                    headerName.classList.add('code-header-name');
                    headerName.append(languageName || i18n('CopyCode'));
                    const headerWrapButton = Icon('menu', 'code-header-button', 'code-header-toggle-wrap');
                    header.append(headerName, headerWrapButton, Icon('copy', 'code-header-button', 'code-header-copy'));
                    container.append(header, content);
                    const result = languageName && highlightCode(fullEntityText, languageName);
                    result && callbackify(result, (html) => {
                        if (html) {
                            element.innerHTML = html;
                        }
                    });
                    usedText = true;
                    if (!result || result instanceof Promise) {
                        element.textContent = fullEntityText;
                    }
                    let lastInnerEntityIndex = findIndexFrom(entities, (n) => n.offset >= endOffset, nasty.i + 1);
                    if (lastInnerEntityIndex === -1)
                        lastInnerEntityIndex = entities.length - 1;
                    else
                        lastInnerEntityIndex -= 1;
                    nasty.i = lastInnerEntityIndex;
                    nasty.usedLength = endOffset;
                    nasty.lastEntity = entities[lastInnerEntityIndex];
                    nextEntity = undefined;
                    processingBlockElement = true;
                }
                else if (!options.noTextFormat) {
                    element = document.createElement('code');
                    element.classList.add('monospace-text');
                }
                break;
            }
            // case 'messageEntityPre': {
            //   if(options.wrappingDraft) {
            //     element = document.createElement('span');
            //     element.style.fontFamily = 'var(--font-monospace)';
            //   } else if(!options.noTextFormat) {
            //     element = document.createElement('pre');
            //     const inner = document.createElement('code');
            //     if(entity.language) {
            //       inner.className = 'language-' + entity.language;
            //       inner.textContent = entityText;
            //       usedText = true;
            //     }
            //   }
            //   break;
            // }
            case 'messageEntityHighlight': {
                element = document.createElement('i');
                element.className = 'text-highlight';
                break;
            }
            case 'messageEntitySubscript': {
                element = document.createElement('sub');
                break;
            }
            case 'messageEntitySuperscript': {
                element = document.createElement('sup');
                break;
            }
            case 'messageEntityAnchor': {
                element = document.createElement('span');
                element.id = entity.name;
                break;
            }
            case 'messageEntityPhone': {
                if (!(options.noLinks && !passEntities[entity._])) {
                    element = document.createElement('a');
                    element.classList.add('phone-url');
                    element.href = encodeEntities('tel:' + fullEntityText);
                }
                break;
            }
            case 'messageEntityBotCommand': {
                // if(!(options.noLinks || options.noCommands || contextExternal)/*  && !entity.unsafe */) {
                if (!options.noLinks && passEntities[entity._]) {
                    let command = fullEntityText.slice(1);
                    let bot;
                    let atPos;
                    if ((atPos = command.indexOf('@')) !== -1) {
                        bot = command.slice(atPos + 1);
                        command = command.slice(0, atPos);
                    }
                    else {
                        bot = options.fromBot;
                    }
                    element = document.createElement('a');
                    element.href = encodeEntities('tg://bot_command?command=' + encodeURIComponent(command) + (bot ? '&bot=' + encodeURIComponent(bot) : ''));
                    if (!contextExternal) {
                        element.setAttribute('onclick', 'execBotCommand(this)');
                    }
                }
                break;
            }
            case 'messageEntityCustomEmoji': {
                if (!IS_CUSTOM_EMOJI_SUPPORTED) {
                    break;
                }
                while ((nextEntity === null || nextEntity === void 0 ? void 0 : nextEntity._) === 'messageEntityEmoji' && nextEntity.offset < endOffset) {
                    ++nasty.i;
                    nasty.lastEntity = nextEntity;
                    nasty.usedLength += nextEntity.length;
                    nextEntity = entities[nasty.i + 1];
                }
                const customEmojiElement = element = CustomEmojiElement.create(entity.document_id);
                const { docId } = customEmojiElement;
                let set = customEmojis.get(docId);
                if (!set)
                    customEmojis.set(docId, set = new Set());
                set.add(customEmojiElement);
                customEmojiElement.dataset.stickerEmoji = fullEntityText;
                if (entity.w) {
                    customEmojiElement.classList.add('custom-emoji-custom-sized');
                    customEmojiElement.style.setProperty('--width', entity.w + 'px');
                    customEmojiElement.style.setProperty('--height', entity.h + 'px');
                }
                if (options.wrappingDraft) {
                    element = document.createElement('img');
                    element.alt = fullEntityText;
                    for (const i in customEmojiElement.dataset) {
                        element.dataset[i] = customEmojiElement.dataset[i];
                    }
                    element.customEmojiElement = customEmojiElement;
                    customEmojiElement.placeholder = element;
                    element.classList.add('custom-emoji-placeholder');
                    element.src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAAtJREFUGFdjYAACAAAFAAGq1chRAAAAAElFTkSuQmCC';
                    property = 'alt';
                    break;
                }
                if (options.isSelectable) {
                    // const s = document.createElement('span');
                    // s.append(fullEntityText);
                    // element.append(s);
                    // element.textContent = fullEntityText;
                    // element.textContent = 'a';
                    // element.contentEditable = 'false';
                    // const x = f();
                    // x.style.display = 'inline-block';
                    // x.contentEditable = 'false';
                    // (lastElement || fragment).append(BOM);
                    // (lastElement || fragment).append(x);
                    element = wrapSomething(element, !!options.customEmojiRenderer);
                    // const a = element;
                    // element = document.createElement('span');
                    // element.append(BOM, a, BOM);
                    // element.contentEditable = 'false';
                }
                property = 'alt';
                break;
            }
            case 'messageEntityEmoji': {
                const isSupported = IS_EMOJI_SUPPORTED &&
                    (!UNSUPPORTED_EMOJI_UNICODES.size || !UNSUPPORTED_EMOJI_UNICODES.has(entity.unicode));
                // if(!(options.wrappingDraft && isSupported)) { // * fix safari emoji
                if (!isSupported) { // no wrapping needed
                    // if(isSupported) { // ! contenteditable="false" нужен для поля ввода, иначе там будет меняться шрифт в Safari, или же рендерить смайлик напрямую, без контейнера
                    //   insertPart(entity, '<span class="emoji">', '</span>');
                    // } else {
                    element = document.createElement('img');
                    element.src = `assets/img/emoji/${entity.unicode}.png`;
                    property = 'alt';
                    element.className = 'emoji emoji-image';
                    // if(options.isSelectable) {
                    //   usedText = true;
                    //   (element as HTMLImageElement).alt = partText;
                    //   element = wrapSomething(element);
                    // }
                    // const a = element;
                    // a.contentEditable = 'false';
                    // element = document.createElement('span');
                    // element.append(a);
                    // element.contentEditable = 'false';
                    // }
                    // } else if(options.mustWrapEmoji) {
                }
                else if (!options.wrappingDraft) {
                    element = document.createElement('span');
                    element.className = 'emoji emoji-native';
                } /*  else if(!IS_SAFARI) {
                  insertPart(entity, '<span class="emoji" contenteditable="false">', '</span>');
                } */
                /* if(!isSupported) {
                  insertPart(entity, `<img src="assets/img/emoji/${entity.unicode}.png" alt="`, `" class="emoji">`);
                } */
                break;
            }
            case 'messageEntityCaret': {
                element = document.createElement('span');
                element.className = 'composer-sel';
                break;
            }
            case 'messageEntityLinebreak': {
                // slice linebreaks before and after quote
                if (options.ignoreNextIndex === nasty.i || (options.wrappingDraft && (nextEntity === null || nextEntity === void 0 ? void 0 : nextEntity._) === 'messageEntityBlockquote' && nextEntity.offset === endOffset)) {
                    usedText = true;
                }
                else if (options.wrappingDraft && IS_FIREFOX) {
                    element = document.createElement('br');
                    usedText = true;
                }
                if (options.doubleLinebreak === nasty.i) {
                    options.doubleLinebreak = undefined;
                    (element || fragment).append('\n\n');
                    usedText = true;
                }
                // if(options.noLinebreaks) {
                //   insertPart(entity, ' ');
                // } else {
                //   insertPart(entity, '<br/>');
                // }
                break;
            }
            case 'messageEntityUrl':
            case 'messageEntityTextUrl': {
                if (!(options.noLinks && !passEntities[entity._])) {
                    // let inner: string;
                    let url = entity.url || fullEntityText;
                    let masked = false;
                    let onclick;
                    const wrapped = wrapUrl(url, entity.safe);
                    url = wrapped.url;
                    onclick = wrapped.onclick;
                    if (options.whitelistedDomains) {
                        try {
                            const hostname = new URL(url).hostname;
                            if (!options.whitelistedDomains.includes(hostname)) {
                                break;
                            }
                        }
                        catch (err) {
                            break;
                        }
                    }
                    if (entity._ === 'messageEntityTextUrl') {
                        if ((nextEntity === null || nextEntity === void 0 ? void 0 : nextEntity._) === 'messageEntityUrl' &&
                            nextEntity.length === entity.length &&
                            nextEntity.offset === entity.offset) {
                            nasty.lastEntity = nextEntity;
                            ++nasty.i;
                        }
                        if (url !== fullEntityText) {
                            masked = true;
                        }
                    }
                    else {
                        masked = isSuspiciousUrl(url);
                        // inner = encodeEntities(replaceUrlEncodings(entityText));
                    }
                    const currentContext = !!onclick;
                    if (!onclick &&
                        masked &&
                        !currentContext &&
                        !options.passMaskedLinks) {
                        onclick = 'showMaskedAlert';
                    }
                    if (options.wrappingDraft) {
                        onclick = undefined;
                    }
                    element = document.createElement('a');
                    element.className = 'anchor-url';
                    element.href = url;
                    if (!currentContext) {
                        // under native hosts (Electron, Android, iOS) the link belongs to the system browser
                        const host = getPlatformHost();
                        (host.isNative && host.capabilities.externalLinks ? setExternalToAnchor : setBlankToAnchor)(element);
                    }
                    if (onclick) {
                        element.setAttribute('onclick', onclick + '(this)');
                    }
                }
                break;
            }
            case 'messageEntityEmail': {
                if (!options.noLinks && !passEntities[entity._]) {
                    element = document.createElement('a');
                    element.href = encodeEntities('mailto:' + fullEntityText);
                    setBlankToAnchor(element);
                }
                break;
            }
            case 'messageEntityCashtag':
            case 'messageEntityHashtag': {
                const contextUrl = !options.noLinks && SITE_HASHTAGS[contextSite];
                if(contextUrl) {
                    const tag = fullEntityText.slice(1);
                    const linkTag = entity._ === 'messageEntityCashtag' ? '$' + tag : tag;
                    element = document.createElement('a');
                    element.className = 'anchor-hashtag';
                    element.href = contextUrl.replace('{1}', encodeURIComponent(linkTag));
                    if(contextExternal) {
                        setBlankToAnchor(element);
                    }
                    else {
                        element.setAttribute('onclick', 'searchByHashtag(this)');
                    }
                }
                break;
            }
            case 'messageEntityMentionName': {
                if (!(options.noLinks && !passEntities[entity._])) {
                    element = document.createElement('a');
                    element.href = buildURLHash('' + entity.user_id);
                    element.className = 'follow';
                    element.dataset.follow = '' + entity.user_id;
                }
                break;
            }
            case 'messageEntityMention': {
                // const contextUrl = !options.noLinks && siteMentions[contextSite];
                if (!options.noLinks) {
                    const username = fullEntityText.slice(1);
                    element = wrapTelegramUrlToAnchor('t.me/' + username);
                    element.className = 'mention';
                    // insertPart(entity, `<a class="mention" href="${contextUrl.replace('{1}', encodeURIComponent(username))}"${contextExternal ? ' target="_blank" rel="noopener noreferrer"' : ''}>`, '</a>');
                }
                break;
            }
            case 'messageEntitySpoiler': {
                if (options.noTextFormat) {
                    const encoded = encodeSpoiler(nasty.text, entity);
                    nasty.text = encoded.text;
                    partText = encoded.entityText;
                    if (endPartOffset !== endOffset) {
                        nasty.usedLength += endOffset - endPartOffset;
                    }
                    let n;
                    for (; n = entities[nasty.i + 1], n && n.offset < endOffset;) {
                        // nasty.usedLength += n.length;
                        ++nasty.i;
                        nasty.lastEntity = n;
                        nextEntity = entities[nasty.i + 1];
                    }
                    if (!IS_FIREFOX) { // Firefox has very poor performance when drawing on canvas
                        element = document.createElement('span');
                        element.className = 'bluff-spoiler';
                        element.append(...partText.split('').map((encodedLetter) => {
                            const letter = document.createElement('span');
                            letter.className = 'bluff-spoiler-letter';
                            letter.textContent = encodedLetter;
                            return letter;
                        }));
                        const canvas = document.createElement('canvas');
                        canvas.className = 'bluff-spoiler-canvas';
                        element.append(canvas);
                        fragment.append(element);
                        DotRenderer.attachBluffTextSpoilerTarget(element, options.textColor);
                        usedText = true;
                    }
                }
                else if (options.wrappingDraft) {
                    element = createMarkupFormatting('spoiler');
                    // element = document.createElement('span');
                    // element.style.fontFamily = 'spoiler';
                    // element.style.fontFamily = 'markup-spoiler';
                }
                else {
                    const container = document.createElement('span');
                    container.className = 'spoiler';
                    element = document.createElement('span');
                    element.className = 'spoiler-text';
                    element.textContent = partText;
                    usedText = true;
                    container.append(element);
                    fragment.append(container);
                    container[`on${CLICK_EVENT_NAME}`] = window.onSpoilerClick;
                }
                break;
            }
            case 'messageEntityTimestamp': {
                if (!options.maxMediaTimestamp || entity.time > options.maxMediaTimestamp) {
                    break;
                }
                element = document.createElement('a');
                element.classList.add('timestamp');
                element.dataset.timestamp = '' + entity.time;
                element.href = '#';
                element.setAttribute('onclick', 'setMediaTimestamp(this)');
                if (options.maxMediaTimestamp === Infinity) {
                    element.classList.add('is-disabled');
                }
                break;
            }
            case 'messageEntityFormattedDate': {
                if (options.noTextFormat) {
                    break;
                }
                element = document.createElement('span');
                if (options.wrappingDraft) {
                    createMarkupFormatting('date', element);
                    element.dataset.date = '' + entity.date;
                }
                else {
                    element.classList.add('formatted-date');
                    element.setAttribute('onclick', 'onFormattedDateClick(this, event)');
                }
                ENTITY_ELEMENT_MAP.set(element, entity);
                if (Object.keys(entity.pFlags).length && !options.wrappingDraft) {
                    usedText = true;
                    element.dataset.originalText = fullEntityText;
                    const updateText = (text) => {
                        element.dataset.fakeText = text;
                        element.textContent = text;
                    };
                    if (entity.pFlags.relative) {
                        if (options.middleware) {
                            let timerId;
                            const update = () => {
                                const result = formatRelativeTime(entity.date, tsNow(true));
                                updateText(I18n.format(result.key, true, result.args));
                                timerId = setTimeout(update, result.updateInterval);
                            };
                            update();
                            options.middleware.onClean(() => clearTimeout(timerId));
                        }
                        else {
                            const result = formatRelativeTime(entity.date, tsNow(true));
                            updateText(I18n.format(result.key, true, result.args));
                        }
                    }
                    else {
                        // Static formatted date/time
                        updateText(formatFormattedDate(entity.date, entity.pFlags));
                    }
                }
                break;
            }
            case 'messageEntityBlockquote': {
                if(options.noTextFormat) {
                    break;
                }
                if(options.noLinebreaks) {
                    element = document.createElement('span');
                    element.classList.add('quote-inline');
                    break;
                }
                if (options.wrappingDraft) {
                    element = createMarkupFormatting('quote');
                    // * ? because of layer migration
                    if ((_h = entity.pFlags) === null || _h === void 0 ? void 0 : _h.collapsed) {
                        element.dataset.collapsed = '1';
                    }
                }
                else {
                    element = document.createElement('blockquote');
                    element.classList.add('quote', 'quote-block');
                    // * ? because of layer migration
                    if ((_j = entity.pFlags) === null || _j === void 0 ? void 0 : _j.collapsed /*  || true */) {
                        const dispose = makeQuoteCollapsable(element);
                        options.middleware.onClean(dispose);
                    }
                }
                element.classList.add('quote-like', 'quote-like-border', 'quote-like-icon');
                setDirection(element);
                processingBlockElement = true;
                break;
            }
            case 'messageEntityDiffInsert':
                element = document.createElement('span');
                element.classList.add('markup-diff-insert');
                break;
            case 'messageEntityDiffDelete':
                element = document.createElement('span');
                element.classList.add('markup-diff-delete');
                break;
            case 'messageEntityDiffReplace': {
                const container = document.createElement('span');
                fragment.appendChild(container);
                const deleted = document.createElement('span');
                deleted.classList.add('markup-diff-delete');
                deleted.textContent = entity.old_text;
                const inserted = document.createElement('span');
                inserted.classList.add('markup-diff-insert');
                container.append(deleted, inserted);
                element = inserted;
                break;
            }
        }
        if (processingBlockElement) {
            let foundNextLinebreakIndex = -1;
            for (let i = nasty.i; i < length; ++i) {
                const n = entities[i];
                if (n._ === 'messageEntityLinebreak' && n.offset >= endOffset) {
                    foundNextLinebreakIndex = i;
                    break;
                }
            }
            if (foundNextLinebreakIndex !== -1 && nasty.text.slice(endOffset, entities[foundNextLinebreakIndex].offset).trim()) {
                foundNextLinebreakIndex = -1;
            }
            if (!options.wrappingDraft && endOffset < nasty.text.length) {
                // * ignore inner linebreak if found and double next linebreak
                if (!element.parentElement) {
                    const container = document.createElement('div');
                    container.append(element);
                    fragment.append(container);
                }
                if (nasty.text[endOffset - 1] === '\n') {
                    let lastInnerLinebreakIndex = -1;
                    for (let i = nasty.i; i < length; ++i) {
                        const n = entities[i];
                        if (n.offset >= endOffset) {
                            break;
                        }
                        if (n._ === 'messageEntityLinebreak') {
                            lastInnerLinebreakIndex = i;
                        }
                    }
                    if (lastInnerLinebreakIndex !== -1) {
                        options.ignoreNextIndex = lastInnerLinebreakIndex;
                    }
                }
                else if (foundNextLinebreakIndex !== -1) {
                    options.ignoreNextIndex = foundNextLinebreakIndex;
                }
                // if(nasty.text[endOffset - 1] === '\n' &&
                //   foundNextLinebreakIndex !== -1 &&
                //   nasty.text[endPartOffset + 1] === '\n') {
                //   options.ignoreNextIndex = foundNextLinebreakIndex - 1;
                //   options.doubleLinebreak = foundNextLinebreakIndex;
                // }
            }
            if (options.wrappingDraft && foundNextLinebreakIndex !== -1) {
                options.ignoreNextIndex = foundNextLinebreakIndex;
            }
            // if(!options.wrappingDraft) {
            //   const i = Icon('quote', 'quote-icon');
            //   element.textContent = partText;
            //   usedText = true;
            //   element.prepend(i);
            // } else {
            //   element.classList.add('quote-use-before');
            // }
        }
        if (!usedText && partText) {
            if (element) {
                if (property) {
                    // @ts-ignore
                    element[property] = partText;
                }
                else {
                    element.append(partText);
                }
            }
            else {
                (element || fragment).append(partText);
            }
        }
        if (element && !element.parentNode) {
            (lastElement || fragment).append(element);
        }
        while(nextEntity && nextEntity.offset < endOffset) {
            ++nasty.i;
            (element || fragment).append(wrapRichText(nasty.text, {...options, voodoo: true}));
            nextEntity = entities[nasty.i + 1];
        }
        // if(!element?.parentNode) {
        //   (lastElement || fragment).append(element ?? partText);
        // }
        if (nasty.usedLength <= endOffset) {
            if (nasty.usedLength < endOffset) {
                (element || fragment).append(nasty.text.slice(nasty.usedLength, endOffset));
                nasty.usedLength = endOffset;
            }
            lastElement = fragment;
            nasty.lastEntity = undefined;
        }
        else if (entity.length > partText.length && element) {
            lastElement = element;
        }
        else {
            lastElement = fragment;
        }
        if (options.voodoo) {
            return fragment;
        }
    }
    if (nasty.lastEntity) {
        nasty.usedLength = nasty.lastEntity.offset + nasty.lastEntity.length;
    }
    if (nasty.usedLength < textLength) {
        (lastElement || fragment).append(nasty.text.slice(nasty.usedLength));
    }
    if ((!options.wrappingDraft || options.customEmojiRenderer) && customEmojis.size) {
        let renderer = options.customEmojiRenderer;
        if (!renderer) {
            renderer = CustomEmojiRendererElement.create(options);
            if(!options.middleware) {
                renderer.autoDestroyOnDisconnect = true;
            }
            fragment.prepend(renderer);
        }
        // if(options.textColor) {
        //   renderer.setTextColor(options.textColor);
        // }
        const loadPromise = renderer.add({
            addCustomEmojis: customEmojis,
            lazyLoadQueue: options.lazyLoadQueue,
            onlyThumb: Boolean(options.onlyThumb || options.wrappingDraft)
        });
        (_k = options.loadPromises) === null || _k === void 0 ? void 0 : _k.push(loadPromise);
        // recordPromise(loadPromise, 'render emojis: ' + docIds.length);
    }
    if (customWraps.size) {
        insertCustomFillers(customWraps);
    }
    if (!options.wrappingDraft && !options.voodoo && nasty.text.includes('\uFFFC')) {
        const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT);
        let textNode;
        while ((textNode = walker.nextNode())) {
            if (textNode.nodeValue && textNode.nodeValue.includes('\uFFFC')) {
                textNode.nodeValue = textNode.nodeValue.replace(/\uFFFC/g, '');
            }
        }
    }
    if(fragment.childNodes.length > 1) {
        fragment.normalize();
    }
    return fragment;
}
export const createCustomFiller = (notFiller) => {
    const x = document.createElement('span');
    x.classList.add(notFiller ? 'input-filler2' : 'input-filler');
    x.textContent = BOM;
    return x;
};
export function isCustomFillerNeededBySiblingNode(node) {
    var _a;
    if (
    // !node?.textContent ||
    // node.textContent.endsWith('\n') ||
    (node === null || node === void 0 ? void 0 : node.textContent) !== BOM ||
        ((_a = node === null || node === void 0 ? void 0 : node.getAttribute) === null || _a === void 0 ? void 0 : _a.call(node, 'contenteditable')) === 'false') {
        // if(!node || (node as HTMLElement).firstElementChild || node.textContent.endsWith('\n')) {
        if (!node || node.textContent !== BOM || node.firstElementChild) {
            return 2;
        }
        else if (node.nodeType === node.ELEMENT_NODE) {
            return 1;
        } /*  else if(node.nodeType === node.TEXT_NODE && !node.nodeValue) {
          (node as CharacterData).insertData(0, BOM);
        } */
    }
    return 0;
}
export function insertCustomFillers(elements) {
    const check = (element, node, method) => {
        const needed = isCustomFillerNeededBySiblingNode(node);
        if (needed === 2) {
            element[method](createCustomFiller());
        }
        else if (needed === 1) {
            node.appendChild(document.createTextNode(BOM));
        }
    };
    for (const element of elements) {
        const { previousSibling, nextSibling } = element;
        check(element, previousSibling, 'before');
        check(element, nextSibling, 'after');
    }
}
window.wrapRichText = wrapRichText;
