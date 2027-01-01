import {openInstantViewInAppBrowser} from '@components/browser';
import {createUniqueStarGiftWebPageBox} from '@components/chat/bubbles/starGiftNative';
import Icon from '@components/icon';
import showAboutAdPopup from '@components/popups/aboutAd';
import {decorateWebPageVideoPreview} from '@components/popups/webPageVideo';
import wrapDocument from '@components/wrappers/document';
import wrapPeerColorPattern from '@components/wrappers/peerColorPattern';
import wrapPhoto from '@components/wrappers/photo';
import wrapSticker from '@components/wrappers/sticker';
import wrapVideo from '@components/wrappers/video';
import WebPageBox from '@components/wrappers/webPage';
import wrapWebPageDescription from '@components/wrappers/webPageDescription';
import wrapWebPageTitle from '@components/wrappers/webPageTitle';
import {UNSAFE_ANCHOR_LINK_TYPES} from '@helpers/addAnchorListener';
import cancelClickOrNextIfNotClick from '@helpers/dom/cancelClickOrNextIfNotClick';
import cancelEvent from '@helpers/dom/cancelEvent';
import htmlToDocumentFragment from '@helpers/dom/htmlToDocumentFragment';
import mediaSizes from '@helpers/mediaSizes';
import {getMiddleware} from '@helpers/middleware';
import setAttachmentSize from '@helpers/setAttachmentSize';
import computeStickerSetPreviewGrid from '@helpers/stickerSetPreviewGrid';
import {i18n} from '@lib/langPack';
import setBlankToAnchor from '@lib/richTextProcessor/setBlankToAnchor';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import wrapUrl from '@lib/richTextProcessor/wrapUrl';
import {STICKER_SET_EMOJI_TEXT_COLOR, STICKER_SET_PREVIEW_BOX_SIZE, getSponsoredPhoto, webPageTypes, webPageTypesSiteNames} from '@components/chat/bubbles/shared';
import backend from '@backend';
import {EntityKind, SearchFilterKind, WebPageAttributeKind} from '@backend/model';

export const BubblesRenderWebPageMixin = {
  async renderWebPageMediaBranch(state) {
    var _k, _l, _m, _o;
    const {
      bubble,
      context,
      factCheckBox,
      getRichTextOptions,
      invertMedia,
      isOut,
      isSponsored,
      loadPromises,
      message,
      messageDiv,
      middleware,
      sponsoredMessage,
      timeSpan,
      totalEntities
    } = state;
                    state.noAttachmentDivNeeded = true;
                    context.attachmentDiv = undefined;
                    const mediaModel = backend.model.media;
                    const webPage = context.messageMedia.webpage;
                    if(!mediaModel.isWebPage(webPage)) {
                        return;
                    }
                    state.processedWebPage = true;
                    const gift = backend.model.gift.fromWebPage(webPage, backend.peers.peek(backend.session.peekMyId()));
                    let storyAttribute, starGiftCollectionAttribute, stickerSetAttribute;
                    if(webPage.attributes) {
                        for(let i = 0; i < webPage.attributes.length; ++i) {
                            const attr = webPage.attributes[i];
                            const attrKind = mediaModel.webPageAttributeKind(attr);
                            if(!storyAttribute && attrKind === WebPageAttributeKind.STORY) storyAttribute = attr;
                            else if(!starGiftCollectionAttribute && attrKind === WebPageAttributeKind.GIFT_COLLECTION) starGiftCollectionAttribute = attr;
                            else if(!stickerSetAttribute && attrKind === WebPageAttributeKind.STICKER_SET) stickerSetAttribute = attr;
                        }
                    }
                    const storyPeerId = storyAttribute && backend.model.peer.peerId(storyAttribute.peer);
                    const storyId = storyAttribute === null || storyAttribute === void 0 ? void 0 : storyAttribute.id;
                    if(storyAttribute) {
                        const replyContainer = await this.getStoryReplyIfExpired(storyPeerId, storyId, true);
                        if(replyContainer === null) {
                            // bubble.classList.add('is-expired-story');
                            // timeSpan.before(replyContainer);
                            // messageDiv.classList.add('expired-story-message');
                            return;
                        }
                    }
                    let wrapped = wrapUrl(webPage.url);
                    // * find entity with anchor
                    const entityModel = backend.model.entity;
                    const urlEntities = totalEntities ? totalEntities.map((entity) => {
                        try {
                            let entityUrl = entity.url;
                            if(!entityUrl && entityModel.kind(entity) === EntityKind.URL) {
                                entityUrl = context.messageMessage.slice(entity.offset, entity.offset + entity.length);
                            }
                            if(!entityUrl) {
                                return;
                            }
                            const w = wrapUrl(entityUrl);
                            const u = new URL(w.url);
                            u.hash = '';
                            return u.toString() === wrapped.url ? w : undefined;
                        }
                        catch(err) { }
                    }).filter(Boolean) : [];
                    if(urlEntities.length === 1) {
                        wrapped = urlEntities[0];
                    }
                    const props = {};
                    const boxRefs = [];
                    const hasSafeUrl = (wrapped.onclick && !UNSAFE_ANCHOR_LINK_TYPES.has(wrapped.onclick)) || isSponsored;
                    const webPageDetails = mediaModel.webPageDetails(webPage);
                    if(webPageDetails.instantView) {
                        const span = document.createElement('span');
                        span.append(Icon('boost', 'inline-icon', 'inline-icon-left'), i18n('WebPage.InstantView'));
                        props.footer = {
                            content: span
                        };
                        boxRefs.push((box) => {
                            this.webPageClickCallbacks.set(box, (e) => {
                                if(e.metaKey || e.ctrlKey) {
                                    return;
                                }
                                cancelClickOrNextIfNotClick(e);
                                openInstantViewInAppBrowser({
                                    webPageId: webPage.id,
                                    cachedPage: webPageDetails.instantView,
                                    siteName: webPageDetails.siteName,
                                    anchor: new URL(wrapped.url).hash
                                });
                            });
                        });
                    }
                    else if(hasSafeUrl) {
                        boxRefs.push((box) => {
                            box.setAttribute('safe', '1');
                        });
                        if(isSponsored) {
                            messageDiv.classList.add('margin-bigger');
                            const wrapped = wrapUrl(sponsoredMessage.url);
                            props.footer = {
                                content: wrapEmojiText(backend.model.message.sponsoredDetails(sponsoredMessage).buttonText),
                                link: !wrapped.onclick,
                                ref: (viewButton) => this.observer.observe(viewButton, this.viewsObserverCallback)
                            };
                            boxRefs.push((box) => {
                                // if(!wrapped.onclick) {
                                //   box.href = wrapped.url;
                                //   setBlankToAnchor(box);
                                // }
                                this.webPageClickCallbacks.set(box, () => {
                                    this.chat.appImManager.onSponsoredBoxClick(message);
                                });
                            });
                        }
                        else {
                            // a custom-emoji set (webPageAttributeStickerSet.pFlags.emojis) says "VIEW EMOJI", a sticker set "VIEW STICKERS"
                            const langPackKey = backend.model.media.isStickerSetEmojis(stickerSetAttribute) ? 'OpenEmojiSet' : (webPageTypes[webPage.type] || 'OpenMessage');
                            props.footer = {
                                content: i18n(langPackKey)
                            };
                            boxRefs.push((box) => {
                                box.dataset.callback = wrapped.onclick;
                            });
                        }
                    }
                    else {
                        const isUnsafe = !backend.model.media.isSafe(context.messageMedia);
                        boxRefs.push((box) => {
                            setBlankToAnchor(box);
                            if(isUnsafe) {
                                box.dataset.callback = 'showMaskedAlert';
                            }
                        });
                    }
                    if((wrapped === null || wrapped === void 0 ? void 0 : wrapped.url) && !isSponsored) {
                        boxRefs.push((box) => {
                            box.href = wrapped.url;
                        });
                    }
                    bubble.classList.add('has-webpage', 'single-media');
                    const sponsoredMedia = sponsoredMessage === null || sponsoredMessage === void 0 ? void 0 : sponsoredMessage.media;
                    let preview;
                    const doc = webPage.document;
                    const hasLargeMedia = backend.model.media.hasLargeMedia(webPage);
                    const hasSmallMedia = hasLargeMedia && backend.model.media.isForceSmallMedia(context.messageMedia);
                    const sponsoredPhoto = sponsoredMessage && getSponsoredPhoto(sponsoredMessage);
                    const photo = (sponsoredPhoto || webPage.photo);
                    // const willHaveSponsoredAvatar = sponsoredMessage && (getPeerId(sponsoredMessage.from_id) !== NULL_PEER_ID || sponsoredPhoto);
                    // const willHaveSponsoredPhoto = sponsoredMessage && sponsoredMessage.pFlags.show_peer_photo && willHaveSponsoredAvatar;
                    const willHaveSponsoredPhoto = !!sponsoredPhoto;
                    const willHaveMedia = !!(photo || doc || storyAttribute || willHaveSponsoredPhoto || gift || starGiftCollectionAttribute || (stickerSetAttribute && stickerSetAttribute.stickers.length));
                    if(willHaveMedia) {
                        preview = document.createElement('div');
                        props.media = {
                            content: preview,
                            position: 'top'
                        };
                    }
                    const lazyLoadQueue = sponsoredMedia ? undefined : this.lazyLoadQueue;
                    if(doc) {
                        if(doc.type === 'gif' || doc.type === 'video' || doc.type === 'round') {
                            const mediaSize = doc.type === 'round' ? mediaSizes.active.round : mediaSizes.active.webpage;
                            if(doc.type === 'round') {
                                bubble.classList.add('round');
                                preview.classList.add('is-round');
                            }
                            else {
                                bubble.classList.add('video');
                            }
                            wrapVideo({
                                doc,
                                container: preview,
                                message: message,
                                boxWidth: mediaSize.width,
                                boxHeight: mediaSize.height,
                                lazyLoadQueue,
                                middleware,
                                isOut,
                                group: this.chat.animationGroup,
                                loadPromises,
                                autoDownload: this.chat.autoDownload,
                                noInfo: backend.model.message.id(message) < 0 && !sponsoredMedia,
                                observer: this.observer,
                                onLoad: this.onVideoLoad,
                                setShowControlsOn: bubble
                            });
                        }
                        else {
                            const docDiv = await wrapDocument({
                                message: message,
                                middleware: bubble.middlewareHelper.get(),
                                autoDownloadSize: this.chat.autoDownload.file,
                                lazyLoadQueue,
                                loadPromises,
                                sizeType: 'documentName',
                                searchContext: {
                                    useSearch: false,
                                    peerId: this.peerId,
                                    inputFilter: backend.model.input.searchFilter(SearchFilterKind.EMPTY)
                                },
                                fontSize: this.chat.appSettings.messagesTextSize,
                                canTranscribeVoice: true
                            });
                            preview.append(docDiv);
                            props.media.hasDocument = true;
                        }
                    }
                    if(webPageDetails.siteName || sponsoredMessage) {
                        let smth;
                        if(sponsoredMessage) {
                            smth = i18n(backend.model.message.isSponsoredRecommended(sponsoredMessage) ? 'SponsoredMessageRecommended' : 'SponsoredMessage');
                            smth.classList.add('text-capitalize');
                        }
                        else if(webPageTypesSiteNames[webPage.type]) {
                            smth = i18n(webPageTypesSiteNames[webPage.type]);
                        }
                        else {
                            smth = wrapEmojiText(webPageDetails.siteName);
                        }
                        if(!sponsoredMessage) {
                            const html = wrapRichText(webPage.url);
                            const a = htmlToDocumentFragment(html).firstElementChild;
                            a.replaceChildren(smth);
                            smth = a;
                        }
                        props.name = {
                            content: smth,
                            tip: sponsoredMessage && backend.model.message.canReport(sponsoredMessage) && {
                                content: i18n('SponsoredMessageAdWhatIsThis'),
                                onClick: (e) => {
                                    cancelEvent(e);
                                    showAboutAdPopup();
                                }
                            }
                        };
                    }
                    const title = wrapWebPageTitle(webPage);
                    if(title.textContent || sponsoredMessage) {
                        props.title = sponsoredMessage ? wrapEmojiText(sponsoredMessage.title) : title;
                    }
                    const description = wrapWebPageDescription(webPage, getRichTextOptions(webPage.entities), isSponsored);
                    if(description.textContent) {
                        props.text = description;
                    }
                    let isSquare = false;
                    if(willHaveSponsoredPhoto || (photo && !doc && !gift)) {
                        bubble.classList.add('photo');
                        const squareBoxSize = 48;
                        const size = (!sponsoredMessage || sponsoredMedia) && photo.sizes[photo.sizes.length - 1];
                        if((!size || (size.w === size.h && !hasLargeMedia) || hasSmallMedia) && (props.name || props.title || props.text)) {
                            bubble.classList.add('is-square-photo');
                            props.media.photoSize = 'square';
                            isSquare = true;
                            preview.style.width = preview.style.height = `${squareBoxSize}px`;
                            // setAttachmentSize({
                            //   photo,
                            //   element: preview,
                            //   boxWidth: squareBoxSize,
                            //   boxHeight: squareBoxSize,
                            //   noZoom: false
                            // });
                        }
                        else if(size.h > size.w && !hasLargeMedia) {
                            bubble.classList.add('is-vertical-photo');
                            props.media.photoSize = 'vertical';
                        }
                        /* const p = sponsoredPhoto?._ === 'photo' ? sponsoredPhoto : photo;

                        if(!p) {
                          const photoIsPeer = sponsoredPhoto && sponsoredPhoto._ !== 'photo';
                          const {node, readyThumbPromise} = avatarNew({
                            middleware,
                            size: squareBoxSize,
                            lazyLoadQueue: this.lazyLoadQueue,
                            peerId: photoIsPeer ? sponsoredPhoto.id.toPeerId(true) : (!sponsoredPhoto ? getPeerId(sponsoredMessage.from_id) : undefined),
                            peer: photoIsPeer ? sponsoredPhoto : undefined
                          });
                          node.classList.add('avatar-full');
                          preview.append(node);
                          readyThumbPromise && loadPromises.push(readyThumbPromise);
                        } else  */ wrapPhoto({
                            photo /* : p */,
                            message,
                            container: preview,
                            boxWidth: isSquare ? 0 : mediaSizes.active.webpage.width,
                            boxHeight: isSquare ? 0 : mediaSizes.active.webpage.height,
                            isOut,
                            lazyLoadQueue,
                            middleware,
                            loadPromises,
                            withoutPreloader: isSquare,
                            // Web-page photos are preview media, not the user's original photo attachment.
                            // Fetch the selected thumbnail even when chat photo auto-download is disabled;
                            // otherwise a web page that has no stripped thumb renders only its text.
                            autoDownloadSize: undefined
                        });
                        if(!sponsoredMessage && !storyAttribute && photo && !doc && !gift) {
                            const webPageVideo = decorateWebPageVideoPreview(preview, webPage);
                            if(webPageVideo) {
                                this.webPageVideoInfo.set(preview, webPageVideo);
                            }
                        }
                    }
                    if(storyAttribute) {
                        bubble.classList.add('photo', 'story');
                        const size = mediaSizes.active.webpage;
                        // set container dimensions before the story is loaded
                        setAttachmentSize({
                            photo: backend.model.media.createPlaceholderPhoto(180, 320),
                            element: preview,
                            boxWidth: size.width,
                            boxHeight: size.height,
                            message: message
                        });
                        this.wrapStory({
                            message: message,
                            bubble,
                            storyPeerId,
                            storyId,
                            container: preview,
                            middleware,
                            loadPromises,
                            boxWidth: size.width,
                            boxHeight: size.height
                        });
                    }
                    if(gift) {
                        bubble.classList.add('gift');
                        preview.style.width = '240px';
                        preview.style.height = '240px';
                        preview.append(createUniqueStarGiftWebPageBox({
                            gift,
                            wrapStickerOptions: {
                                play: true,
                                loop: false,
                                middleware,
                                lazyLoadQueue,
                                group: this.chat.animationGroup
                            },
                            middleware
                        }));
                        props.text = undefined;
                    }
                    else if(starGiftCollectionAttribute) {
                        await wrapSticker({
                            doc: starGiftCollectionAttribute.icons[0],
                            div: preview,
                            middleware,
                            lazyLoadQueue,
                            play: true,
                            loop: false,
                            group: this.chat.animationGroup
                        });
                        preview.style.width = '48px';
                        preview.style.height = '48px';
                        props.media.photoSize = 'square';
                        isSquare = true;
                    }
                    else if(stickerSetAttribute === null || stickerSetAttribute === void 0 ? void 0 : stickerSetAttribute.stickers.length) {
                        const stickers = stickerSetAttribute.stickers;
                        const {side, cellSize, boxSize} = computeStickerSetPreviewGrid(stickers.length, STICKER_SET_PREVIEW_BOX_SIZE);
                        preview.style.width = preview.style.height = `${boxSize}px`;
                        preview.classList.add('webpage-stickerset-grid');
                        preview.style.setProperty('--sticker-grid-side', '' + side);
                        props.media.photoSize = 'square';
                        isSquare = true;
                        const isEmoji = backend.model.media.isStickerSetEmojis(stickerSetAttribute);
                        // custom-emoji sets flagged `text_color` are tinted with the message text color
                        const textColor = isEmoji && backend.model.media.isStickerTextColor(stickerSetAttribute) ? STICKER_SET_EMOJI_TEXT_COLOR : undefined;
                        for(let i = 0; i < side * side && i < stickers.length; ++i) {
                            const cell = document.createElement('div');
                            cell.classList.add('webpage-stickerset-cell');
                            preview.append(cell);
                            wrapSticker({
                                doc: stickers[i],
                                div: cell,
                                middleware,
                                lazyLoadQueue,
                                group: this.chat.animationGroup,
                                width: cellSize,
                                height: cellSize,
                                play: true,
                                loop: true,
                                loadPromises,
                                isCustomEmoji: isEmoji,
                                textColor
                            });
                        }
                    }
                    if(preview) {
                        props.media.position = invertMedia || isSquare ? 'top' : 'bottom';
                    }
                    WebPageBox(Object.assign(Object.assign({}, props), {
                        middleware,
                        ref: (box) => {
                            boxRefs.forEach((ref) => ref(box));
                            if(factCheckBox && !invertMedia) {
                                factCheckBox.before(box);
                            }
                            else if(timeSpan) {
                                if(invertMedia) {
                                    timeSpan.parentElement.prepend(box);
                                    box.parentElement.classList.add('mt-bigger');
                                }
                                else
                                    timeSpan.before(box);
                            }
                            else {
                                messageDiv.append(box);
                            }
                            // * peer-color background-emoji pattern behind the box (like replies/quotes).
                            // out-messages render with the out palette (no index pattern); sponsored carry their
                            // own color override that isn't on the cached peer, so skip them.
                            if(!isOut && !isSponsored) {
                                wrapPeerColorPattern({
                                    peerId: message.fwdFromId || backend.model.message.senderPeerId(message),
                                    container: box,
                                    middleware,
                                    canvasClassName: 'webpage-background-canvas'
                                });
                            }
                        },
                        clickable: true
                    }));
                    return;
  },
  async renderWebPagePreview({message, media, middleware}) {
      const middlewareHelper = getMiddleware();
      const previewMiddleware = middlewareHelper.get();
      middleware.onDestroy(() => middlewareHelper.destroy());
      const bubble = document.createElement('div');
      bubble.middlewareHelper = middlewareHelper;
      bubble.dataset.mid = '' + backend.model.message.id(message);
      bubble.dataset.peerId = '' + message.peerId;
      bubble.dataset.timestamp = '' + backend.model.message.date(message);
      const previewMessage = backend.model.message.buildWebPagePreview(message, media);
      bubble._ugramMessage = previewMessage;
      await this.renderMessage({
          message: previewMessage,
          bubble,
          middleware: previewMiddleware,
          previewOnly: true
      });
      if(!middleware() || !previewMiddleware())
          return;
      const box = bubble.querySelector('.webpage');
      box === null || box === void 0 ? void 0 : box.remove();
      return box;
  }
};
