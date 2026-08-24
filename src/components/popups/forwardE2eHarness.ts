import rootScope from '@lib/rootScope';
import showPickUserPopup from '@components/popups/pickUser';

export function showForwardShareModalE2E() {
  return showPickUserPopup({
    titleLangKey: 'ShareWith',
    peerType: ['custom'],
    multiSelect: 'enabled',
    showTopPeers: true,
    footerButtonProps: {langKey: 'Send'},
    getMoreCustom: async() => ({
      result: [rootScope.myId],
      isEnd: true
    }),
    onSelect: () => undefined
  });
}
