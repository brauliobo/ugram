export function createGroupPermissionsActions(options) {
  return {
    limit: (callback) => import('@components/popups/channelsTooMuch')
      .then(({handleChannelsTooMuch}) => handleChannelsTooMuch(callback)),
    openPermissions: options.openPermissions,
    pickException(chatId, onSelect) {
      void import('@components/popups/pickUser').then(({default: showPickUserPopup}) => {
        showPickUserPopup({
          titleLangKey: 'Exceptions',
          peerType: ['channelParticipants'],
          placeholder: 'ExceptionModal.Search.Placeholder',
          peerId: -chatId,
          exceptSelf: true,
          onSelect: (chosen) => {
            setTimeout(() => onSelect(chosen[0].peerId), 0);
          }
        });
      });
    },
    convertToGigagroup: (chatId) => import('@components/popups/convertToGigagroup')
      .then(({default: showConvertToGigagroupPopup}) => showConvertToGigagroupPopup(chatId))
  };
}
