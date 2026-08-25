import {handleChannelsTooMuch} from '@components/popups/channelsTooMuch';
import showPickUserPopup from '@components/popups/pickUser';

export function createGroupPermissionsActions(options) {
  return {
    limit: handleChannelsTooMuch,
    openPermissions: options.openPermissions,
    pickException(chatId, onSelect) {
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
    },
    convertToGigagroup: (chatId) => import('@components/popups/convertToGigagroup')
      .then(({default: showConvertToGigagroupPopup}) => showConvertToGigagroupPopup(chatId))
  };
}
