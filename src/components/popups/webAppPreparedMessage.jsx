var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PopupElement from '.';
import safeAssign from '@helpers/object/safeAssign';
import {onCleanup} from 'solid-js';
import {I18nTsx} from '@helpers/solid/i18n';
import {createBubbleLayout} from '@components/chat/bubbles/bubbleLayout';
import {createFakeBubbles} from '@components/chat/bubbles/fakeBubbles';
import {PeerTitleTsx} from '@components/peerTitleTsx';
import css from '@components/popups/webAppPreparedMessage.module.scss';
import wrapPhoto from '@components/wrappers/photo';
import classNames from '@helpers/string/classNames';
import setAttachmentSize from '@helpers/setAttachmentSize';
import mediaSizes from '@helpers/mediaSizes';
import wrapSticker from '@components/wrappers/sticker';
import wrapVideo from '@components/wrappers/video';
import wrapDocument from '@components/wrappers/document';
import {useAppSettings} from '@helpers/solid/appSettings';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import {showPickUser2Popup} from '@components/popups/pickUser';
import appImManager from '@lib/appImManager';
import generateQId from '@appManagers/utils/inlineBots/generateQId';

function PreparedMessageBubbles(props) {
    const preview = createFakeBubbles({
        className: css.bubbles,
        contentClass: css.bubblesContent
    });
    preview.content.append(props.children);
    onCleanup(() => preview.destroy());
    return preview.element;
}
function PreparedBubbleLayout(props) {
    const layout = createBubbleLayout(props);
    onCleanup(() => layout.destroy());
    return layout.element;
}
export default class PopupWebAppPreparedMessage extends PopupElement {
    constructor(options) {
        let finished = false;
        super(css.popup, {
            closable: true,
            overlayClosable: true,
            body: true,
            title: 'BotSharePreparedMessageTitle',
            buttons: [
                {
                    langKey: 'ShareFile',
                    callback: () => __awaiter(this, void 0, void 0, function* () {
                        const availableTypes = new Set(this.message.peer_types.map(it => it._));
                        const chosenPeerId = yield showPickUser2Popup({
                            peerType: ['dialogs', 'contacts'],
                            filterPeerTypeBy: (peer) => {
                                if(peer._ === 'user') {
                                    if(peer.id === this.botId && availableTypes.has('inlineQueryPeerTypeSameBotPM'))
                                        return true;
                                    if(peer.pFlags.bot && availableTypes.has('inlineQueryPeerTypeBotPM'))
                                        return true;
                                    if(availableTypes.has('inlineQueryPeerTypePM'))
                                        return true;
                                }
                                if(peer._ === 'chat' && availableTypes.has('inlineQueryPeerTypeChat'))
                                    return true;
                                if(peer._ === 'channel') {
                                    if(peer.pFlags.broadcast && availableTypes.has('inlineQueryPeerTypeBroadcast'))
                                        return true;
                                    if(peer.pFlags.megagroup && availableTypes.has('inlineQueryPeerTypeChat'))
                                        return true;
                                }
                                return false;
                            },
                            chatRightsActions: ['send_inline']
                        }).catch(() => undefined);
                        if(!chosenPeerId) {
                            return false;
                        }
                        yield appImManager.setInnerPeer({peerId: chosenPeerId});
                        const queryAndResultIds = generateQId(this.message.query_id, this.message.result.id);
                        const sent = yield this.managers.appInlineBotsManager.sendInlineResult(chosenPeerId, this.botId, queryAndResultIds, Object.assign(Object.assign({inlineResult: this.message.result}, appImManager.chat.getMessageSendingParams()), {clearDraft: true}));
                        if(!sent) {
                            return false;
                        }
                        finished = true;
                        this.dispatchEvent('finish');
                        return true;
                    })
                },
                {
                    langKey: 'Cancel',
                    callback: () => {
                        finished = true;
                        this.dispatchEvent('finish', 'USER_DECLINED');
                    }
                }
            ]
        });
        this.addEventListener('close', () => {
            if(!finished) {
                this.dispatchEvent('finish', 'USER_DECLINED');
            }
        });
        safeAssign(this, options);
        this.appendSolidBody(() => this._construct());
    }
    _construct() {
        var _a;
        const result = this.message.result;
        const sendMessage = result.send_message;
        let text;
        let entities;
        let attachmentDiv;
        let contentDiv;
        let bubbleClass = css.bubble;
        const bubbleContainerStyle = {};
        switch(sendMessage._) {
            case 'botInlineMessageText':
            case 'botInlineMessageMediaAuto':
            case 'botInlineMessageMediaWebPage':
                text = sendMessage.message;
                entities = sendMessage.entities;
                break;
        }
        let justMedia = false;
        if(result._ === 'botInlineMediaResult' || result.thumb) {
            attachmentDiv = document.createElement('div');
            attachmentDiv.classList.add('attachment');
            if(text) {
                attachmentDiv.classList.add('no-brb');
                bubbleClass += ' with-media-tail';
            }
            else {
                bubbleClass += ' has-plain-media-tail';
            }
        }
        if(result._ === 'botInlineMediaResult') {
            if(result.type === 'photo' && result.photo) {
                bubbleClass += ' photo';
                wrapPhoto({
                    photo: result.photo,
                    container: attachmentDiv,
                    withTail: true,
                    isOut: true,
                    middleware: this.middlewareHelper.get()
                });
            }
            else if(result.document) {
                const doc = result.document;
                if(result.type === 'sticker') {
                    justMedia = true;
                    bubbleClass += ' sticker';
                    if(doc.animated) {
                        bubbleClass += 'sticker-animated';
                    }
                    const boxSize = doc.animated ? mediaSizes.active.animatedSticker : mediaSizes.active.staticSticker;
                    setAttachmentSize({
                        photo: doc,
                        element: attachmentDiv,
                        boxWidth: boxSize.width,
                        boxHeight: boxSize.height
                    });
                    bubbleContainerStyle['min-width'] = boxSize.width + 'px';
                    bubbleContainerStyle['min-height'] = boxSize.height + 'px';
                    wrapSticker({
                        doc,
                        div: attachmentDiv,
                        middleware: this.middlewareHelper.get(),
                        play: true,
                        liteModeKey: 'stickers_chat',
                        loop: true,
                        withThumb: true,
                        isOut: true
                    });
                }
                else if(result.type === 'video') {
                    const isRound = doc.type === 'round';
                    justMedia = isRound;
                    bubbleClass += isRound ? ' round' : ' video';
                    wrapVideo({
                        doc,
                        message: {
                            _: 'message',
                            media: {
                                _: 'messageMediaDocument',
                                document: doc
                            }
                        },
                        container: attachmentDiv,
                        middleware: this.middlewareHelper.get(),
                        boxWidth: mediaSizes.active.regular.width,
                        boxHeight: mediaSizes.active.regular.height,
                        isOut: true
                    });
                }
                else {
                    bubbleClass += ' document-message is-single-document';
                    const container = document.createElement('div');
                    container.classList.add('document-container');
                    const wrapper = document.createElement('div');
                    wrapper.classList.add('document-wrapper');
                    container.append(wrapper);
                    contentDiv = container;
                    const [appSettings] = useAppSettings();
                    wrapDocument({
                        message: {
                            _: 'message',
                            pFlags: {is_outgoing: true},
                            media: {
                                _: 'messageMediaDocument',
                                document: doc
                            }
                        },
                        middleware: this.middlewareHelper.get(),
                        sizeType: 'documentName',
                        fontSize: appSettings.messagesTextSize,
                        canTranscribeVoice: false,
                        isOut: true
                    }).then((div) => {
                        wrapper.append(div);
                        if(text) {
                            const message = document.createElement('div');
                            message.classList.add('document-message');
                            const rich = wrapRichText(text, {entities});
                            message.append(rich);
                            wrapper.append(message);
                        }
                    });
                }
            }
        }
        else if(result._ === 'botInlineResult' && result.thumb && result.thumb.mime_type.indexOf('image/') === 0) {
            bubbleClass += ' photo';
            wrapPhoto({
                photo: result.thumb,
                container: attachmentDiv,
                withTail: true,
                isOut: true,
                middleware: this.middlewareHelper.get()
            });
        }
        return (<>
        <PreparedMessageBubbles>
          <PreparedBubbleLayout className={classNames(css.bubble, bubbleClass)} justMedia={justMedia} contentStyle={bubbleContainerStyle} text={text} textEntities={entities} out tail={!justMedia} via={this.botId} group="single" attachment={attachmentDiv} content={contentDiv} replyMarkup={(_a = result.send_message) === null || _a === void 0 ? void 0 : _a.reply_markup}/>
        </PreparedMessageBubbles>

        <div class={css.text}>
          <I18nTsx key='BotSharePreparedMessageText' args={<PeerTitleTsx peerId={this.botId.toPeerId()}/>}/>
        </div>
      </>);
    }
}
