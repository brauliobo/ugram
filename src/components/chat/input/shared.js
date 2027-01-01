import {ChatType} from '@components/chat/chatType';
import {createAppSettingsContract} from '@lib/appSettingsContract';
import {ChatRight} from '@backend/model';

export const appSettingsContract = createAppSettingsContract();
export const HOT_CHAT_INPUTS = import.meta.hot ? [] : null;
export const REPLY_IN_TOPIC = false;

export const POSTING_NOT_ALLOWED_MAP = {
  [ChatRight.SEND_VOICES]: 'GlobalAttachVoiceRestricted',
  [ChatRight.SEND_STICKERS]: 'GlobalAttachStickersRestricted',
  [ChatRight.SEND_GIFS]: 'GlobalAttachGifRestricted',
  [ChatRight.SEND_MEDIA]: 'GlobalAttachMediaRestricted',
  [ChatRight.SEND_TEXT]: 'GlobalSendMessageRestricted',
  [ChatRight.SEND_POLLS]: 'ErrorSendRestrictedPollsAll',
  [ChatRight.SEND_INLINE]: 'GlobalAttachInlineRestricted'
};

export const CLASS_NAME = 'chat-input';
export const PEER_EXCEPTIONS = new Set([ChatType.Scheduled, ChatType.Stories, ChatType.Saved]);

export const AUTO_COMPLETE_REG_EXP = /(\s|^)((?:(?:@|#|^\/)\S*)|(?::|^[^:@#\/])(?!.*[:@#\/]).*)$/;
export const MESSAGE_INPUT_MAX_HEIGHT_DEFAULT = 440; // 27.5rem
export const MESSAGE_INPUT_MAX_HEIGHT_MOBILE = 160; // 10rem
export const MESSAGE_INPUT_MAX_HEIGHT_MIN = 36;
export const SHORT_VIEWPORT_HEIGHT = 480; // 30rem
export const SHORT_VIEWPORT_RESERVED = 160; // 10rem reserved for chrome

export function resetWebPageState(input) {
  input.lastUrl = '';
  delete input.noWebPage;
  input.willSendWebPage = null;
}
