export const businessContract = Object.freeze({
  domain: 'business',
  capability: 'business',
  methods: Object.freeze([
    'confirmBotConnection',
    'disablePeerConnectedBot',
    'getBotConnectionReviews',
    'getConnectedBot',
    'rejectBotConnection',
    'resolveBusinessChatLink',
    'searchBusinessBots',
    'toggleConnectedBotPaused',
    'updateConnectedBot'
  ])
});
