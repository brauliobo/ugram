import PopupElement from '@components/popups';
import {toastNew} from '@components/toast';
import getFileMimeType from '@helpers/files/getFileMimeType';
import IMAGE_MIME_TYPES_SUPPORTED from '@environment/imageMimeTypesSupport';
import VIDEO_MIME_TYPES_SUPPORTED from '@environment/videoMimeTypesSupport';
import AUDIO_MIME_TYPES_SUPPORTED from '@environment/audioMimeTypeSupport';
import shake from '@helpers/dom/shake';
import liteMode from '@helpers/liteMode';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import {ChatType} from '@components/chat/chatType';
import PopupMakePaid from '@components/popups/makePaid';
import {PAYMENT_REJECTED} from '@components/chat/paidMessagesInterceptor';
import {recordRecentHashtags} from '@components/chat/hashtagsStore';
import {makeDateFromTimestamp} from '@helpers/date/makeDateFromTimestamp';
import backend from '@backend';
import {ChatRight} from '@backend/model';

export function buildHeaderMenuButtons(popup, canSend) {
  const canSendPhotos = canSend[ChatRight.SEND_PHOTOS];
  const canSendVideos = canSend[ChatRight.SEND_VIDEOS];
  const canSendDocs = canSend[ChatRight.SEND_DOCUMENTS];

  return [{
    icon: 'plusround',
    text: 'Add',
    onClick: () => {
      popup.chat.input.onAttachClick(false, false, false);
    },
    verify: () => popup.canHaveMultipleFiles()
  }, {
    icon: 'image',
    text: 'Popup.Attach.AsMedia',
    onClick: () => popup.changeType('media'),
    verify: () => {
      if(!popup.hasAnyMedia() || popup.willAttach.type !== 'document' || popup.isEditingMediaFromAlbum()) {
        return false;
      }
      if(!canSendPhotos && !canSendVideos) {
        return false;
      }
      if(!canSendPhotos || !canSendVideos) {
        const mimeTypes = canSendPhotos ? IMAGE_MIME_TYPES_SUPPORTED : VIDEO_MIME_TYPES_SUPPORTED;
        const {files} = popup.partition(mimeTypes);
        if(files.length) {
          return false;
        }
      }
      return true;
    }
  }, {
    icon: 'document',
    text: 'SendAsFile',
    onClick: () => popup.changeType('document'),
    verify: () => popup.files.length === 1 && popup.willAttach.type !== 'document' && canSendDocs && !popup.isEditingMediaFromAlbum()
  }, {
    icon: 'document',
    text: 'SendAsFiles',
    onClick: () => popup.changeType('document'),
    verify: () => popup.files.length > 1 && popup.willAttach.type !== 'document' && canSendDocs && !popup.isEditingMediaFromAlbum()
  }, {
    icon: 'groupmedia',
    text: 'Popup.Attach.GroupMedia',
    onClick: () => popup.changeGroup(true),
    verify: () => backend.supports('messages.albums') && !popup.willAttach.group && popup.canGroupSomething() && popup.canCheckIfHasGif() && !popup.hasGif() && popup.canHaveMultipleFiles()
  }, {
    icon: 'groupmediaoff',
    text: 'Popup.Attach.UngroupMedia',
    onClick: () => popup.changeGroup(false),
    verify: () => popup.willAttach.group && popup.canGroupSomething() && popup.canCheckIfHasGif() && !popup.hasGif() && popup.canHaveMultipleFiles()
  }, {
    icon: 'mediaspoiler',
    text: 'EnablePhotoSpoiler',
    onClick: () => popup.changeSpoilers(true),
    verify: () => popup.canToggleSpoilers(true, true)
  }, {
    icon: 'mediaspoiler',
    text: 'Popup.Attach.EnableSpoilers',
    onClick: () => popup.changeSpoilers(true),
    verify: () => popup.canToggleSpoilers(true, false)
  }, {
    icon: 'mediaspoileroff',
    text: 'DisablePhotoSpoiler',
    onClick: () => popup.changeSpoilers(false),
    verify: () => popup.canToggleSpoilers(false, true)
  }, {
    icon: 'mediaspoileroff',
    text: 'Popup.Attach.RemoveSpoilers',
    onClick: () => popup.changeSpoilers(false),
    verify: () => popup.canToggleSpoilers(false, false)
  }, {
    icon: 'captionup',
    text: 'CaptionAbove',
    onClick: () => popup.moveCaption(true),
    verify: () => popup.canMoveCaption() && !popup.willAttach.invertMedia
  }, {
    icon: 'captiondown',
    text: 'CaptionBelow',
    onClick: () => popup.moveCaption(false),
    verify: () => popup.canMoveCaption() && !!popup.willAttach.invertMedia
  }, {
    icon: 'cash_circle',
    text: 'PaidMedia.Menu.Edit',
    onClick: () => {
      PopupElement.createPopup(PopupMakePaid, (value) => {
        popup.setPaidMedia(value);
      }, popup.willAttach.stars);
    },
    verify: () => !!popup.willAttach.stars && popup.canSendPaidMedia()
  }, {
    icon: 'cash_circle',
    text: 'PaidMedia.Menu',
    onClick: () => {
      PopupElement.createPopup(PopupMakePaid, (value) => {
        popup.setPaidMedia(value);
      });
    },
    verify: () => !popup.willAttach.stars && popup.canSendPaidMedia()
  }];
}

export async function performNewMediaSend(popup, PopupNewMediaCtor, force = false) {
  if(popup.fileConversions.size) {
    return;
  }
  let {value: caption, entities} = getRichValueWithCaret(popup.messageInputField.input, true, false);
  if(caption.length > popup.captionLengthMax) {
    toastNew({langPackKey: 'Error.PreviewSender.CaptionTooLong'});
    return;
  }
  const {input} = popup.chat;
  const ephemeralCommandResolution = popup.getEphemeralCommandResolution(caption);
  if(!popup.pinnedEphemeralSendingParams && !input.verifyEphemeralCommand(caption)) {
    return;
  }
  const ephemeralReceiverId = popup.pinnedEphemeralSendingParams?.ephemeralReceiverId ||
    (ephemeralCommandResolution.state === 'resolved' ? ephemeralCommandResolution.receiverId : undefined);
  const isEphemeral = !!popup.pinnedEphemeralSendingParams || ephemeralCommandResolution.state !== 'none';
  if(isEphemeral && !popup.isEditing() && (popup.chat.type === ChatType.Scheduled || input.scheduleDate)) {
    toastNew({langPackKey: 'Ephemeral.CantSchedule'});
    return;
  }
  if(isEphemeral && popup.willAttach.sendFileDetails.length > 1) {
    popup.files.splice(1);
    popup.willAttach.sendFileDetails.splice(1);
    toastNew({langPackKey: 'Ephemeral.SingleAttachment'});
  }
  const isSlowModeActive = () => input.showSlowModeTooltipIfNeeded({
    sendingFew: popup.messagesCount() > 1,
    container: popup.btnConfirm.parentElement,
    element: popup.btnConfirm
  });
  if(!popup.isEditing() && !isEphemeral && (await isSlowModeActive())) {
    return;
  }
  const canSend = await PopupNewMediaCtor.canSend(Object.assign(
    Object.assign({}, popup.chat.getMessageSendingParams()),
    {onlyVisible: isEphemeral}
  ));
  const willAttach = popup.willAttach;
  willAttach.isMedia = willAttach.type === 'media' || undefined;
  const {sendFileDetails, isMedia} = willAttach;
  let foundBad = false;
  popup.iterate((sendFileParams) => {
    if(foundBad) {
      return;
    }
    const isBad = sendFileParams.map((params) => {
      const isVideoFile = () => VIDEO_MIME_TYPES_SUPPORTED.has(getFileMimeType(params.file)) || popup.canConvertMov(params.file);
      const checks = [
        [AUDIO_MIME_TYPES_SUPPORTED, 'GlobalAttachAudioRestricted', ChatRight.SEND_AUDIOS],
        [() => !popup.isMediaFile(params.file), 'GlobalAttachDocumentsRestricted', ChatRight.SEND_DOCUMENTS]
      ];
      if(isMedia) {
        checks.unshift(
          [IMAGE_MIME_TYPES_SUPPORTED, 'GlobalAttachPhotoRestricted', ChatRight.SEND_PHOTOS],
          [() => isVideoFile() && params.isAnimated, 'GlobalAttachGifRestricted', ChatRight.SEND_GIFS],
          [isVideoFile, 'GlobalAttachVideoRestricted', ChatRight.SEND_VIDEOS]
        );
      }
      const found = checks.find(([verify]) => {
        return typeof verify === 'function' ? verify() : verify.has(getFileMimeType(params.file));
      });
      if(found) {
        return canSend[found[2]] ? undefined : found[1];
      }
      return (!isMedia && !canSend[ChatRight.SEND_DOCUMENTS] && 'GlobalAttachDocumentsRestricted') || undefined;
    });
    const key = isBad.find((i) => typeof i === 'string');
    if(key) {
      toastNew({langPackKey: key});
      if(liteMode.isAvailable('animations')) {
        shake(popup.body);
      }
    }
    foundBad || (foundBad = !!key);
  });
  if(foundBad) {
    return;
  }
  if(popup.chat.type === ChatType.Scheduled && !popup.isEditing() && !force) {
    popup.chat.input.scheduleSending(
      () => {
        popup.send(true);
      },
      popup.chat.input.editMessage?.date ? makeDateFromTimestamp(popup.chat.input.editMessage.date) : undefined
    );
    return;
  }
  const {length} = sendFileDetails;
  const sendingParams = popup.chat.getMessageSendingParams();
  if(isEphemeral) {
    Object.assign(sendingParams, popup.pinnedEphemeralSendingParams);
    sendingParams.ephemeral = true;
    sendingParams.ephemeralReceiverId = ephemeralReceiverId;
  } else {
    sendingParams.ephemeral = undefined;
    sendingParams.ephemeralReceiverId = undefined;
  }
  const preparedPaymentResult = !isEphemeral && !input.editMsgId ?
    await input.paidMessageInterceptor.prepareStarsForPayment(popup.starsState.totalMessages()) :
    undefined;
  if(preparedPaymentResult === PAYMENT_REJECTED) {
    return;
  }
  sendingParams.confirmedPaymentResult = preparedPaymentResult;
  let effect = popup.effect?.();
  if(caption) {
    recordRecentHashtags(caption);
  }
  popup.iterate((sendFileParams) => {
    if(caption && sendFileParams.length !== length) {
      backend.messages.sendText(Object.assign(
        Object.assign({}, sendingParams),
        {text: caption, entities, effect}
      ));
      caption = entities = effect = undefined;
    }
    const willSendPaidMedia = popup.willSendPaidMedia();
    const d = sendFileParams.map((params) => Object.assign(Object.assign({}, params), {
      file: popup.prepareEditedFileForSending(params) || popup.convertedFiles.get(params.file)?.file || params.scaledBlob || params.file,
      width: params.editResult?.width || params.width,
      height: params.editResult?.height || params.height,
      spoiler: willSendPaidMedia ? undefined : !!params.mediaSpoiler,
      editResult: undefined
    }));
    const w = Object.assign(Object.assign({}, willAttach), {sendFileDetails: d});
    if(!willSendPaidMedia) {
      delete w.stars;
    }
    if(!popup.chat.input.editMessage) {
      const options = {...sendingParams, caption, entities, effect, isMedia, ...w};
      if(backend.supports('messages.albums')) backend.messages.sendGrouped(options);
      else backend.messages.sendFile({...options, ...d[0]});
    } else {
      backend.messages.editMessageMedia({
        message: popup.chat.input.editMessage,
        text: caption,
        options: {
          entities,
          invertMedia: willAttach.invertMedia,
          scheduleDate: sendingParams.scheduleDate,
          isMedia
        },
        sendFileDetails: d[0]
      });
      popup.chat.input.onMessageSent();
    }
    caption = entities = effect = undefined;
  });
  if(isEphemeral && !popup.isEditing()) {
    input.onMessageSent(true, true, true);
  } else if(sendingParams.replyToMsgId || sendingParams.suggestedPost) {
    input.onHelperCancel();
  }
  popup.wasDraft = undefined;
  popup.hide();
}
