import rootScope from '@lib/rootScope';
import showPickUserPopup from '@components/popups/pickUser';

export function showForwardShareModalE2E() {
  return showPickUserPopup({
    titleLangKey: 'ShareTo',
    peerType: ['custom'],
    multiSelect: 'enabled',
    useTopics: true,
    showSelectedChips: false,
    recipientGrid: true,
    footerButtonProps: {langKey: 'Send'},
    getMoreCustom: async() => ({
      result: [rootScope.myId],
      isEnd: true
    }),
    onSelect: () => undefined
  });
}
