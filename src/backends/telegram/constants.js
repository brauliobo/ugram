export const REPLIES_PEER_ID = 1271266957;
export const VERIFICATION_CODES_BOT_ID = 489000;
export const REPLIES_HIDDEN_CHANNEL_ID = 777;
export const HIDDEN_PEER_ID = 2666000;
export const SERVICE_PEER_ID = 777000;
export const T_ME_PREFIXES = new Set(['web', 'k', 'z', 'a']);
export const STARS_CURRENCY = 'XTR';
export const TON_CURRENCY = 'TON';

export const TELEGRAM_BACKEND_CONSTANTS = Object.freeze({
  cryptoCurrency: TON_CURRENCY,
  hiddenForwardPeerId: HIDDEN_PEER_ID,
  repliesHiddenChannelId: REPLIES_HIDDEN_CHANNEL_ID,
  repliesPeerId: REPLIES_PEER_ID,
  servicePeerId: SERVICE_PEER_ID,
  verificationCodesPeerId: VERIFICATION_CODES_BOT_ID,
  virtualCurrency: STARS_CURRENCY,
  webLinkPrefixes: T_ME_PREFIXES
});
