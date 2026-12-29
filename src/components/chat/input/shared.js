import {ChatType} from '@components/chat/chatType';
import {createAppSettingsContract} from '@lib/appSettingsContract';

export const appSettingsContract = createAppSettingsContract();
export const HOT_CHAT_INPUTS = import.meta.hot ? [] : null;
export const REPLY_IN_TOPIC = false;

export const POSTING_NOT_ALLOWED_MAP = {
  send_voices: 'GlobalAttachVoiceRestricted',
  send_stickers: 'GlobalAttachStickersRestricted',
  send_gifs: 'GlobalAttachGifRestricted',
  send_media: 'GlobalAttachMediaRestricted',
  send_plain: 'GlobalSendMessageRestricted',
  send_polls: 'ErrorSendRestrictedPollsAll',
  send_inline: 'GlobalAttachInlineRestricted'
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
